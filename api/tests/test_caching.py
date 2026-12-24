"""CDN headers, and how the station list behaves when BMRCL is slow or down."""

import asyncio
import json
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


class Upstream:
    def __init__(self, delay: float = 0.0, fail: bool = False) -> None:
        self.delay, self.fail, self.calls = delay, fail, 0

    async def get_json(self, _path):
        self.calls += 1
        await asyncio.sleep(self.delay)
        if self.fail:
            raise UpstreamApiError("down")
        return ROWS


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
            return {"results": {"TValue": 10}}

    class Stop:
        def __init__(self, code):
            self.code = code

    fares = FareCache(ttl_seconds=900, client=Fares())
    for n in range(FARE_CACHE_LIMIT + 5):
        await fares.quote(Stop(str(n)), 1, Stop("X"), 1)
    assert len(fares.entries) == FARE_CACHE_LIMIT
    assert ("0", "1", "X", "1") not in fares.entries


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(main, "catalog_cache", main.catalog_cache)
    main.catalog_cache.current = None
    main.catalog_cache.fresh_until = 0
    monkeypatch.setattr(main.catalog_cache, "client", Upstream())

    async def quote(*_args, **_kwargs):
        return {"TValue": 70, "PeakCSCValue": 66, "CSCValue": 63, "GTValue": 60, "FareZone": "1"}

    monkeypatch.setattr(main.fare_cache, "quote", quote)
    with TestClient(main.app) as test_client:
        yield test_client
    main.catalog_cache.current = None
    main.catalog_cache.fresh_until = 0


PLAN = "/api/v1/journeys/plan?from_station_code=WHTM&to_station_code=CBPK"


@pytest.mark.parametrize(
    ("path", "seconds"),
    [
        ("/api/v1/lines", 3600),
        ("/api/v1/lines/PL/stations", 3600),
        ("/api/v1/stations/KGWA", 3600),
        ("/api/v1/stations/search?query=majestic", 3600),
        (PLAN, 900),
        ("/api/v1/maps", 86400),
    ],
)
def test_cdn_lifetimes(client, path, seconds):
    response = client.get(path)
    assert response.status_code == 200
    assert f"s-maxage={seconds}" in response.headers["cache-control"]


def test_fares_are_never_served_stale(client):
    assert "stale" not in client.get(PLAN).headers["cache-control"]


def test_an_old_list_is_only_cached_briefly(client, monkeypatch):
    monkeypatch.setattr(main.catalog_cache, "client", Upstream(fail=True))
    assert client.get("/api/v1/lines").headers["cache-control"] == "public, max-age=0, s-maxage=60"


@pytest.mark.parametrize("path", ["/api/v1/stations/NOPE", "/api/v1/lines/NOPE/stations", PLAN.replace("CBPK", "WHTM")])
def test_errors_are_not_cached(client, path):
    response = client.get(path)
    assert response.status_code in (400, 404)
    assert "cache-control" not in response.headers
