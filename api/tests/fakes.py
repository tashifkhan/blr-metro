"""A stand-in for BMRCL that can be slow, down or wrong."""

import asyncio
import json
import re
from pathlib import Path

from core.errors import UpstreamApiError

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


def cdn_seconds(response) -> int:
    return int(re.search(r"s-maxage=(\d+)", response.headers["cache-control"]).group(1))
