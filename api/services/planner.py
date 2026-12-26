"""A path from the graph, then one live fare call."""

from __future__ import annotations

import math
import time
from collections import OrderedDict
from dataclasses import dataclass, field

from clients.bmrc import BmrcClient
from core.errors import UpstreamApiError
from schemas.journey import Fare, JourneyPlan, Parking, Strategy
from schemas.station import Station
from services.catalog import Catalog
from services.graph import find_path, legs_from_path, ref_for


FARE_CACHE_LIMIT = 1024


@dataclass(frozen=True)
class FareQuote:
    """One BMRCL answer, already checked, and when it stops being fresh."""

    fare: Fare
    two_wheeler: int | None
    four_wheeler: int | None
    lcv: int | None
    expires_at: float

    @property
    def seconds_left(self) -> int:
        return max(0, int(self.expires_at - time.monotonic()))


def _price(raw: dict, key: str) -> float:
    try:
        price = float(raw[key])
    except (KeyError, TypeError, ValueError):
        price = math.nan
    # float() accepts "NaN", which would reach the caller as a null price, and
    # True, which would be a fare of 1.
    if isinstance(raw.get(key), bool) or not math.isfinite(price) or price < 0:
        raise UpstreamApiError("BMRCL fare response omitted a price.")
    return price


def _spaces(raw: dict, key: str) -> int | None:
    try:
        return int(raw[key])
    except (KeyError, TypeError, ValueError, OverflowError):
        return None


def parse_quote(raw: dict, expires_at: float) -> FareQuote:
    """Raises UpstreamApiError when a price is missing, so it's never cached."""

    return FareQuote(
        fare=Fare(
            zone=str(raw.get("FareZone") or ""),
            token=_price(raw, "TValue"),
            smart_card_peak=_price(raw, "PeakCSCValue"),
            smart_card_off_peak=_price(raw, "CSCValue"),
            group_ticket=_price(raw, "GTValue"),
        ),
        two_wheeler=_spaces(raw, "vTwoWheeler"),
        four_wheeler=_spaces(raw, "vFourWheeler"),
        lcv=_spaces(raw, "vLCV"),
        expires_at=expires_at,
    )


@dataclass
class FareCache:
    ttl_seconds: float
    client: BmrcClient
    entries: OrderedDict[tuple[str, int, str, int], FareQuote] = field(default_factory=OrderedDict)

    async def quote(
        self, origin: Station, origin_line: int, destination: Station, destination_line: int
    ) -> FareQuote:
        key = (origin.code, origin_line, destination.code, destination_line)
        cached = self.entries.get(key)
        if cached is not None and time.monotonic() < cached.expires_at:
            return cached
        # Counted from before the call, so the age can only be overstated.
        expires_at = time.monotonic() + self.ttl_seconds
        payload = await self.client.post_json(
            "/users/fare/get-fare-details",
            {
                "from": {"value": origin.code, "groupId": str(origin_line)},
                "to": {"value": destination.code, "groupId": str(destination_line)},
            },
        )
        results = payload.get("results") if isinstance(payload, dict) else None
        if not isinstance(results, dict) or results.get("TValue") is None:
            message = ""
            if isinstance(payload, dict):
                message = str(payload.get("messages") or payload.get("resultMsg") or "")
            raise UpstreamApiError(
                message or "BMRCL did not return a fare.",
            )
        quote = parse_quote(results, expires_at)
        self.entries[key] = quote
        self.entries.move_to_end(key)
        if len(self.entries) > FARE_CACHE_LIMIT:
            self.entries.popitem(last=False)
        return quote


@dataclass(frozen=True)
class PlannedJourney:
    plan: JourneyPlan
    fare_seconds_left: int


def _other(strategy: Strategy) -> Strategy:
    return "minimum-interchange" if strategy == "least-distance" else "least-distance"


async def plan_journey(
    catalog: Catalog,
    fares: FareCache,
    origin_code: str,
    destination_code: str,
    strategy: Strategy,
) -> PlannedJourney:
    origin_code = origin_code.strip().upper()
    destination_code = destination_code.strip().upper()
    path = find_path(catalog, origin_code, destination_code, strategy)
    legs, interchanges = legs_from_path(catalog, path)
    origin = catalog.stations[origin_code]
    destination = catalog.stations[destination_code]
    quote = await fares.quote(origin, path.line_ids[0], destination, path.line_ids[-1])
    plan = JourneyPlan(
        from_station=ref_for(origin),
        to_station=ref_for(destination),
        strategy=strategy,
        strategies_differ=path.codes
        != find_path(catalog, origin_code, destination_code, _other(strategy)).codes,
        station_count=path.hops,
        legs=legs,
        interchanges=interchanges,
        fare=quote.fare,
        parking_at_origin=Parking(
            station_code=origin.code,
            station_name=origin.name,
            two_wheeler=quote.two_wheeler,
            four_wheeler=quote.four_wheeler,
            lcv=quote.lcv,
        ),
    )
    return PlannedJourney(plan, quote.seconds_left)
