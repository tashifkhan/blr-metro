"""CDN headers, and how the station list behaves when BMRCL is slow or down."""

import asyncio
import json
import re
import time
from dataclasses import replace
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import main
from core.errors import UpstreamApiError
from core.single_flight import LoopLock
from services.catalog import CatalogCache
from services.graph import adjacency
from services.planner import FARE_CACHE_LIMIT, FareCache

ROWS = json.loads((Path(__file__).parent / "fixtures" / "stations.json").read_text(encoding="utf-8"))


FARE_ROW = {"TValue": 70, "PeakCSCValue": 66, "CSCValue": 63, "GTValue": 60, "FareZone": "1"}


class Upstream:
    """BMRCL, with each part able to be slow, down or wrong."""

    def __init__(self, delay: float = 0.0, fail: bool = False, stations=ROWS, news=None, fare=None) -> None:
        self.delay, self.fail, self.calls, self.fare_calls = delay, fail, 0, 0
        self.stations, self.news, self.fare = stations, news or {"results": []}, fare or FARE_ROW

    async def get_json(self, path):
        self.calls += 1
        await asyncio.sleep(self.delay)
        if self.fail:
            raise UpstreamApiError("down")
        return self.news if "news" in path else self.stations

    async def post_json(self, _path, _body):
        self.fare_calls += 1
        return {"results": self.fare}


def cache_for(upstream, **kwargs) -> CatalogCache:
    return CatalogCache(ttl_seconds=900, client=upstream, **kwargs)


async def test_concurrent_requests_share_one_fetch():
    upstream = Upstream(delay=0.02)
    cache = cache_for(upstream)
    results = await asyncio.gather(*(cache.get() for _ in range(20)))
    assert upstream.calls == 1
    assert all(result is results[0] for result in results)
    assert not cache.degraded


async def test_slow_upstream_gets_the_snapshot_and_a_backoff():
    upstream = Upstream(delay=5)
    cache = cache_for(upstream, refresh_wait_seconds=0.02)
    catalog = await cache.get()
    assert catalog.source == "snapshot"
    assert cache.degraded
    await cache.get()
    assert upstream.calls == 1, "a second request must not wait for BMRCL again"


async def test_failed_refresh_keeps_the_last_live_list_then_recovers():
    upstream = Upstream()
    cache = cache_for(upstream)
    live = await cache.get()
    upstream.fail = True
    cache.fresh_until = 0
    assert await cache.get() is live
    assert cache.degraded
    upstream.fail = False
    cache.fresh_until = 0
    assert (await cache.get()).source == "live"
    assert not cache.degraded


def test_locks_work_across_event_loops():
    lock = LoopLock()

    async def contend():
        async def hold():
            async with lock.get():
                await asyncio.sleep(0.001)

        await asyncio.gather(hold(), hold(), hold())

    asyncio.run(contend())
    asyncio.run(contend())


async def test_graph_is_built_once_per_catalog():
    cache = cache_for(Upstream())
    first = await cache.get()
    assert adjacency(first) is adjacency(first)
    cache.fresh_until = 0
    assert adjacency(await cache.get()) is not adjacency(first)


async def test_fare_cache_is_bounded():
    class Fares:
        async def post_json(self, _path, _body):
            return {"results": FARE_ROW}

    class Stop:
        def __init__(self, code):
            self.code = code

    fares = FareCache(ttl_seconds=900, client=Fares())
    for n in range(FARE_CACHE_LIMIT + 5):
        await fares.quote(Stop(str(n)), 1, Stop("X"), 1)
    assert len(fares.entries) == FARE_CACHE_LIMIT
    assert ("0", 1, "X", 1) not in fares.entries


@pytest.mark.parametrize("rows", [[{}], [None], ROWS["results"][:5]], ids=["no codes", "not rows", "five rows"])
async def test_a_broken_station_list_never_replaces_a_good_one(rows):
    upstream = Upstream()
    cache = cache_for(upstream)
    good = await cache.get()
    upstream.stations = {"results": rows}
    cache.fresh_until = 0
    assert await cache.get() is good
    assert cache.degraded


@pytest.fixture
def upstream(monkeypatch):
    fake = Upstream()
    monkeypatch.setattr(main.catalog_cache, "client", fake)
    monkeypatch.setattr(main.fare_cache, "client", fake)
    monkeypatch.setattr(main.bmrc_client, "get_json", fake.get_json)

    def reset():
        main.catalog_cache.current = None
        main.catalog_cache.fresh_until = 0
        main.catalog_cache.degraded = False
        main.fare_cache.entries.clear()

    reset()
    yield fake
    reset()


@pytest.fixture
def client(upstream):
    with TestClient(main.app) as test_client:
        yield test_client


def cdn_seconds(response) -> int:
    return int(re.search(r"s-maxage=(\d+)", response.headers["cache-control"]).group(1))


PLAN = "/api/v1/journeys/plan?from_station_code=WHTM&to_station_code=CBPK"


@pytest.mark.parametrize(
    ("path", "seconds"),
    [
        ("/api/v1/lines", 3600),
        ("/api/v1/lines/PL/stations", 3600),
        ("/api/v1/stations/KGWA", 3600),
        ("/api/v1/stations/search?query=majestic", 3600),
        ("/api/v1/news", 300),
        ("/api/v1/maps", 86400),
    ],
)
def test_cdn_lifetimes(client, path, seconds):
    response = client.get(path)
    assert response.status_code == 200
    assert cdn_seconds(response) == seconds


def test_a_fare_gets_fifteen_minutes_in_total(client, upstream):
    first = client.get(PLAN)
    assert 890 <= cdn_seconds(first) <= 900
    assert "stale" not in first.headers["cache-control"]

    # Ten minutes later another strategy misses the CDN and reuses the quote.
    key, quote = next(iter(main.fare_cache.entries.items()))
    main.fare_cache.entries[key] = replace(quote, expires_at=time.monotonic() + 300)
    later = client.get(PLAN + "&strategy=minimum-interchange")
    assert upstream.fare_calls == 1
    assert 290 <= cdn_seconds(later) <= 300

    main.fare_cache.entries[key] = replace(quote, expires_at=time.monotonic() + 0.9)
    assert client.get(PLAN).headers["cache-control"] == "no-store"


@pytest.mark.parametrize(
    "broken",
    [{"TValue": 70}, {**FARE_ROW, "TValue": "NaN"}, {**FARE_ROW, "GTValue": "Infinity"}, {**FARE_ROW, "CSCValue": -1}, {**FARE_ROW, "TValue": True}],
    ids=["missing", "nan", "infinite", "negative", "boolean"],
)
def test_a_fare_with_an_unusable_price_is_not_kept(client, upstream, broken):
    upstream.fare = broken
    assert client.get(PLAN).status_code == 502
    upstream.fare = FARE_ROW
    assert client.get(PLAN).status_code == 200
    assert upstream.fare_calls == 2


GOOD_NOTICE = {"Id": 7, "NewsDescriptionEng": "Late trains"}
BROKEN_NOTICES = [{"NewsDescriptionEng": "Closure"}, {"Id": "seven"}, None, {"Id": 8, "from_date": 5}]


@pytest.mark.parametrize("rows", [None, *([row] for row in BROKEN_NOTICES)])
def test_unreadable_notices_are_an_error_not_an_empty_list(client, upstream, rows):
    upstream.news = {"results": rows}
    response = client.get("/api/v1/news")
    assert response.status_code == 502
    assert "cache-control" not in response.headers


@pytest.mark.parametrize("row", BROKEN_NOTICES)
def test_the_notices_that_can_be_read_are_not_cached_without_the_rest(client, upstream, row):
    upstream.news = {"results": [GOOD_NOTICE, row]}
    response = client.get("/api/v1/news")
    assert [item["id"] for item in response.json()] == [7]
    assert response.headers["cache-control"] == "no-store"


def test_no_notices_is_an_answer_when_both_feeds_work(client, upstream):
    response = client.get("/api/v1/news")
    assert (response.status_code, response.json()) == (200, [])
    assert cdn_seconds(response) == 300


def test_an_old_list_is_only_cached_briefly(client, upstream):
    upstream.fail = True
    assert cdn_seconds(client.get("/api/v1/lines")) == 60
    assert cdn_seconds(client.get(PLAN)) == 60


@pytest.mark.parametrize("path", ["/api/v1/stations/NOPE", "/api/v1/lines/NOPE/stations", PLAN.replace("CBPK", "WHTM")])
def test_errors_are_not_cached(client, path):
    response = client.get(path)
    assert response.status_code in (400, 404)
    assert "cache-control" not in response.headers


def test_a_trip_planned_on_an_old_list_stays_short_if_the_list_recovers(client, upstream):
    upstream.fail = True
    answer = upstream.post_json

    async def recover_first(path, body):
        upstream.fail = False
        main.catalog_cache.fresh_until = 0
        await main.catalog_cache.get()
        return await answer(path, body)

    upstream.post_json = recover_first
    response = client.get(PLAN)
    assert not main.catalog_cache.degraded
    assert cdn_seconds(response) <= 60
