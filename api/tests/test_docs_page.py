"""The /api page: what search engines read, and that its facts match the API."""

import json
import re

import pytest
from fastapi.testclient import TestClient

import main
from routes.home import ENDPOINTS, landing_html
from services.catalog import read_snapshot


@pytest.fixture(scope="module")
def client():
    with TestClient(main.app) as test_client:
        yield test_client


def one(pattern: str) -> str:
    found = re.findall(pattern, landing_html(), flags=re.S)
    assert len(found) == 1, (pattern, found)
    return found[0]


def test_head_has_one_of_each_tag():
    assert 30 <= len(one(r"<title>(.*?)</title>")) <= 65
    assert 100 <= len(one(r'<meta name="description" content="(.*?)">')) <= 170
    assert one(r'<link rel="canonical" href="(.*?)">') == "https://blr-metro.tashif.codes/api"
    one(r"<h1>(.*?)</h1>")
    graph = json.loads(one(r'<script type="application/ld\+json">(.*?)</script>'))["@graph"]
    assert [item["@type"] for item in graph] == ["WebAPI", "BreadcrumbList"]


def test_page_is_cached_at_the_cdn(client):
    assert "s-maxage=86400" in client.get("/api").headers["cache-control"]


def test_every_endpoint_listed_exists_and_none_are_missing():
    schema = set(main.app.openapi()["paths"])
    listed = {item.path for item in ENDPOINTS}
    assert listed <= schema
    assert schema - listed == {"/api/v1/maps/{family}/file"}  # described under /maps


def test_line_codes_and_counts_come_from_the_station_list():
    catalog = read_snapshot()
    page = landing_html()
    assert f"{len(catalog.stations)} stations on {len(catalog.lines)} lines" in page
    for line in catalog.lines:
        assert f"<code>{line.code}</code> (" in page
    assert page.count("<polyline") == len(catalog.lines)


@pytest.mark.parametrize("item", ENDPOINTS, ids=lambda item: item.path)
def test_stated_cache_times_match_the_headers(item):
    import core.cdn as cdn

    stated = {"15 minutes": cdn.FARE, "1 hour": cdn.CATALOG, "5 minutes": cdn.NEWS, "1 day": cdn.MAP_LIST}
    seconds = {"15 minutes": 900, "1 hour": 3600, "5 minutes": 300, "1 day": 86400}
    if item.cached == "not cached":
        return
    assert f"s-maxage={seconds[item.cached]}" in stated[item.cached]
