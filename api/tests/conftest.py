import pytest
from fastapi.testclient import TestClient

import main
from tests.fakes import Upstream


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
