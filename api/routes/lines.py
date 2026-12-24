from fastapi import APIRouter, Response

from core.cdn import catalog_policy
from schemas.station import Line, LineDetail
from services.catalog import CatalogCache

router = APIRouter(prefix="/lines", tags=["lines"])


def bind(cache: CatalogCache) -> APIRouter:
    @router.get("", response_model=list[Line])
    async def list_lines(response: Response) -> list[Line]:
        catalog = await cache.get()
        catalog_policy(response, cache.degraded)
        lines: list[Line] = []
        for line in catalog.lines:
            summary = Line.model_validate(line.model_dump(exclude={"stations"}))
            if line.stations:
                summary.start_station = line.stations[0].name
                summary.end_station = line.stations[-1].name
            lines.append(summary)
        return lines

    @router.get("/{line_code}/stations", response_model=LineDetail)
    async def line_stations(line_code: str, response: Response) -> LineDetail:
        catalog = await cache.get()
        catalog_policy(response, cache.degraded)
        return catalog.line(line_code)

    return router
