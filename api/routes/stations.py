from fastapi import APIRouter, Query, Response

from core.cdn import catalog_policy
from schemas.station import Station
from services.catalog import CatalogCache, search_stations

router = APIRouter(prefix="/stations", tags=["stations"])


def bind(cache: CatalogCache) -> APIRouter:
    @router.get("/search", response_model=list[Station])
    async def search(response: Response, query: str = Query(default="")) -> list[Station]:
        catalog = await cache.get()
        catalog_policy(response, cache.degraded)
        return search_stations(catalog, query)

    @router.get("/{station_code}", response_model=Station)
    async def station(station_code: str, response: Response) -> Station:
        catalog = await cache.get()
        catalog_policy(response, cache.degraded)
        return catalog.station(station_code)

    return router
