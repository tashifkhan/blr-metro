from typing import Literal

from fastapi import APIRouter, Query, Response

from core.cdn import fare_policy
from schemas.journey import JourneyPlan
from services.catalog import CatalogCache
from services.planner import FareCache, plan_journey

router = APIRouter(prefix="/journeys", tags=["journeys"])


def bind(cache: CatalogCache, fares: FareCache) -> APIRouter:
    @router.get("/plan", response_model=JourneyPlan)
    async def plan(
        response: Response,
        from_station_code: str = Query(..., min_length=1),
        to_station_code: str = Query(..., min_length=1),
        strategy: Literal["least-distance", "minimum-interchange"] = "least-distance",
    ) -> JourneyPlan:
        catalog = await cache.get()
        # Read now: the list can recover while the fare is on its way.
        degraded = cache.degraded
        planned = await plan_journey(
            catalog,
            fares,
            from_station_code,
            to_station_code,
            strategy,
        )
        fare_policy(response, planned.fare_seconds_left, degraded)
        return planned.plan

    return router
