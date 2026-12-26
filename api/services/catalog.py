"""Turn the BMRCL station dump into one station per code, ordered by line."""

from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass, field
from functools import lru_cache

from clients.bmrc import BmrcClient
from core.config import settings
from core.errors import ApiRequestError, UpstreamApiError
from core.single_flight import LoopLock
from schemas.station import LineDetail, Station, StationLine

# Words the site actually sends. A new colour passes through unmapped.
COLOR_HEX = {
    "purple": "#7B2D8E",
    "green": "#1B8A3E",
    "yellow": "#F2C200",
    "pink": "#E31C79",
}

LINE_CODES = {
    1: "PL",
    2: "GL",
    3: "YL",
    4: "PK",
}


# Loose box around the network. BMRCL's feed has coordinates outside it, and
# nearly all of them are one slipped zero: Seetharam Palya comes as
# 12.098092, 77.070887 for 12.98092, 77.70887, and Peenya as 13.328985 for
# 13.0328985.
LAT_RANGE = (12.75, 13.15)
LNG_RANGE = (77.35, 77.85)
# A repaired station may sit at most this far from a trusted station on its
# line, per station between them (metres).
REPAIR_STEP_M = 2_500
METRES_PER_DEGREE = 111_320


def in_box(lat: float | None, lng: float | None) -> bool:
    return (
        lat is not None
        and lng is not None
        and LAT_RANGE[0] < lat < LAT_RANGE[1]
        and LNG_RANGE[0] < lng < LNG_RANGE[1]
    )


def zero_slips(value: float, low: float, high: float) -> dict[float, int]:
    """Readings of `value` with one '0' added, or one or two dropped, after the
    decimal point, that land inside (low, high), each with its edit count. The
    value itself is the only reading, at zero edits, when already inside."""

    if low < value < high:
        return {value: 0}
    whole, _, frac = repr(value).partition(".")
    if not frac.isdigit():
        return {}
    variants = {frac[:i] + "0" + frac[i:]: 1 for i in range(len(frac) + 1)}
    zeros = [i for i, ch in enumerate(frac) if ch == "0"]
    for i in zeros:
        variants.setdefault(frac[:i] + frac[i + 1 :], 1)
        for j in zeros:
            if j > i:
                variants.setdefault(frac[:i] + frac[i + 1 : j] + frac[j + 1 :], 2)
    found: dict[float, int] = {}
    for variant, edits in variants.items():
        if not variant:
            continue
        candidate = float(f"{whole}.{variant}")
        if low < candidate < high:
            found[candidate] = min(edits, found.get(candidate, edits))
    return found


def distance_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    dy = (a[0] - b[0]) * METRES_PER_DEGREE
    dx = (a[1] - b[1]) * METRES_PER_DEGREE * 0.9715  # cos(13.0°)
    return (dx * dx + dy * dy) ** 0.5


def load_fallback_coordinates(path=None) -> dict[str, tuple[float, float]]:
    """Positions for stations whose BMRCL coordinate is missing or beyond
    repair, keyed by station code."""

    target = path or settings.bmrc_coordinates_path
    if not target.exists():
        return {}
    raw = json.loads(target.read_text(encoding="utf-8"))
    return {
        str(code).upper(): (float(point[0]), float(point[1]))
        for code, point in raw.items()
        if not code.startswith("_")
    }


def repair_coordinates(
    stations: dict[str, Station],
    orders: list[list[str]],
    fallback: dict[str, tuple[float, float]] | None = None,
) -> dict[str, Station]:
    """Undo slipped zeros in coordinates outside the box.

    A reading is kept when it lands within reach of the nearest trusted
    stations either side on its line and no other reading with as few edits
    does. Anything else takes the fallback position, or None, so clients
    don't send a rider to a field near Mandya.
    """

    trusted = {code: (s.latitude, s.longitude) for code, s in stations.items() if in_box(s.latitude, s.longitude)}
    out = dict(stations)
    for code, station in stations.items():
        if code in trusted:
            continue
        lat, lng = station.latitude, station.longitude
        # Candidate point -> edits it took. Fewest edits wins; a tie is a guess.
        candidates: dict[tuple[float, float], int] = {}
        if lat is not None and lng is not None:
            for a, lat_edits in zero_slips(lat, *LAT_RANGE).items():
                for b, lng_edits in zero_slips(lng, *LNG_RANGE).items():
                    candidates[(a, b)] = lat_edits + lng_edits
        fits = {p: n for p, n in candidates.items() if fits_line(p, code, orders, trusted)}
        fewest = min(fits.values(), default=None)
        best = [p for p, n in fits.items() if n == fewest]
        point = best[0] if len(best) == 1 else (fallback or {}).get(code, (None, None))
        out[code] = station.model_copy(update={"latitude": point[0], "longitude": point[1]})
    return out


def fits_line(
    point: tuple[float, float],
    code: str,
    orders: list[list[str]],
    trusted: dict[str, tuple[float, float]],
) -> bool:
    """True when `point` is within reach of the nearest trusted station on
    each side of `code`, on every line that has one."""

    checked = False
    for order in orders:
        if code not in order:
            continue
        at = order.index(code)
        for direction in (-1, 1):
            i = at + direction
            while 0 <= i < len(order) and order[i] not in trusted:
                i += direction
            if not 0 <= i < len(order):
                continue
            checked = True
            if distance_m(point, trusted[order[i]]) > REPAIR_STEP_M * abs(i - at):
                return False
    return checked


def line_code_for(line_id: int) -> str:
    return LINE_CODES.get(line_id, f"L{line_id}")


def clean_text(value: object) -> str:
    if value is None:
        return ""
    return str(value).replace("\r", "").replace("\n", "").strip()


def color_hex(word: str) -> str | None:
    return COLOR_HEX.get(word.strip().lower())


@dataclass(eq=False)
class Catalog:
    stations: dict[str, Station]
    lines: list[LineDetail]
    source: str = "live"

    def station(self, code: str) -> Station:
        found = self.stations.get(code.upper())
        if found is None:
            raise ApiRequestError(f"Unknown station code {code}.", status_code=404)
        return found

    def line(self, code: str) -> LineDetail:
        needle = code.upper()
        for line in self.lines:
            if line.code == needle:
                return line
        raise ApiRequestError(f"Unknown line code {code}.", status_code=404)


def load_interchange_aliases(path=None) -> dict[str, str]:
    """Extra codes that name a station we already have. Empty in v1."""

    target = path or settings.bmrc_interchanges_path
    if not target.exists():
        return {}
    raw = json.loads(target.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        return {}
    return {str(key).upper(): str(value).upper() for key, value in raw.items()}


def normalize_rows(
    rows: list[dict],
    aliases: dict[str, str] | None = None,
) -> Catalog:
    aliases = {key.upper(): value.upper() for key, value in (aliases or {}).items()}
    grouped: dict[str, list[dict]] = {}
    for row in rows:
        code = clean_text(row.get("vStationCode")).upper()
        if not code:
            continue
        code = aliases.get(code, code)
        grouped.setdefault(code, []).append(row)

    stations: dict[str, Station] = {}
    by_line: dict[int, list[tuple[int, str]]] = {}

    for code, group in grouped.items():
        # Prefer the row whose display name is longest when names disagree.
        named = max(group, key=lambda row: len(clean_text(row.get("vStationName"))))
        line_refs: list[StationLine] = []
        seen_lines: set[int] = set()
        for row in sorted(group, key=lambda item: int(item["LineID"])):
            line_id = int(row["LineID"])
            if line_id in seen_lines:
                continue
            seen_lines.add(line_id)
            color = clean_text(row.get("color_code")).lower() or "unknown"
            order = int(row.get("stationOrder") or 0)
            line_refs.append(
                StationLine(
                    line_code=line_code_for(line_id),
                    line_id=line_id,
                    line_name=clean_text(row.get("eng_linename")).title(),
                    line_name_kn=clean_text(row.get("kan_linename")),
                    color=color,
                    color_hex=color_hex(color),
                    order=order,
                )
            )
            by_line.setdefault(line_id, []).append((order, code))

        lat = named.get("latitude")
        lng = named.get("longitude")
        stations[code] = Station(
            code=code,
            name=clean_text(named.get("vStationName")),
            name_kn=clean_text(named.get("vStationNameK")),
            latitude=float(lat) if lat not in (None, "") else None,
            longitude=float(lng) if lng not in (None, "") else None,
            interchange=len(line_refs) > 1,
            lines=line_refs,
        )

    for members in by_line.values():
        members.sort(key=lambda item: (item[0], item[1]))
    stations = repair_coordinates(
        stations,
        [[code for _, code in members] for members in by_line.values()],
        load_fallback_coordinates(),
    )

    lines: list[LineDetail] = []
    for line_id, members in sorted(by_line.items()):
        ordered = [stations[code] for _, code in members]
        sample = ordered[0].lines[0]
        for station in ordered:
            for ref in station.lines:
                if ref.line_id == line_id:
                    sample = ref
                    break
        lines.append(
            LineDetail(
                code=line_code_for(line_id),
                line_id=line_id,
                name=sample.line_name,
                name_kn=sample.line_name_kn,
                color=sample.color,
                color_hex=sample.color_hex,
                station_count=len(ordered),
                stations=ordered,
            )
        )

    return Catalog(stations=stations, lines=lines)


def read_snapshot(path=None) -> Catalog:
    target = path or settings.bmrc_snapshot_path
    payload = json.loads(target.read_text(encoding="utf-8"))
    rows = payload["results"] if isinstance(payload, dict) else payload
    catalog = normalize_rows(rows, load_interchange_aliases())
    catalog.source = "snapshot"
    return catalog


@lru_cache(maxsize=1)
def snapshot_size() -> int:
    return len(read_snapshot().stations)


@dataclass
class CatalogCache:
    """The live station list, refreshed at most once at a time.

    A request never waits longer than `refresh_wait_seconds` for BMRCL. Past
    that it gets the last list this process saw, or the checked-in snapshot,
    and the next try waits `retry_seconds` so an outage doesn't slow every
    request down. `degraded` is true while the last refresh has failed.
    """

    ttl_seconds: float
    client: BmrcClient
    refresh_wait_seconds: float = 4.0
    retry_seconds: float = 60.0
    current: Catalog | None = None
    aliases: dict[str, str] = field(default_factory=dict)
    fresh_until: float = 0.0
    degraded: bool = False
    _lock: LoopLock = field(default_factory=LoopLock, repr=False)

    def __post_init__(self) -> None:
        self.aliases = load_interchange_aliases()

    async def get(self) -> Catalog:
        if self.current is not None and time.monotonic() < self.fresh_until:
            return self.current
        async with self._lock.get():
            if self.current is not None and time.monotonic() < self.fresh_until:
                return self.current
            try:
                async with asyncio.timeout(self.refresh_wait_seconds):
                    self.current = await self._fetch()
                self.degraded = False
                self.fresh_until = time.monotonic() + self.ttl_seconds
            except (UpstreamApiError, TimeoutError, AttributeError, KeyError, TypeError, ValueError):
                if self.current is None:
                    self.current = read_snapshot()
                self.degraded = True
                self.fresh_until = time.monotonic() + min(self.retry_seconds, self.ttl_seconds)
            return self.current

    async def _fetch(self) -> Catalog:
        payload = await self.client.get_json("/users/master/getStations")
        rows = payload["results"]
        if not isinstance(rows, list) or not rows:
            raise UpstreamApiError("BMRCL station list was empty.")
        catalog = normalize_rows(rows, self.aliases)
        # The network only grows. A list this short is a broken feed, and it
        # would sit at the CDN for an hour.
        if len(catalog.stations) * 2 < snapshot_size():
            raise UpstreamApiError("BMRCL station list was incomplete.")
        return catalog


def search_stations(catalog: Catalog, query: str) -> list[Station]:
    needle = query.strip().casefold()
    stations = list(catalog.stations.values())
    stations.sort(key=lambda station: station.name.casefold())
    if not needle:
        return stations
    return [
        station
        for station in stations
        if needle in station.name.casefold() or needle in station.name_kn.casefold()
    ]
