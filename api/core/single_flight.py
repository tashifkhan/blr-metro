"""A lock that survives a change of event loop.

Vercel's Python builder can run each request on its own event loop, and an
asyncio.Lock that has been waited on belongs to the loop it was waited on.

Two loops running at once would each fetch. That costs a request and nothing
else, since both store the same kind of answer.
"""

import asyncio


class LoopLock:
    def __init__(self) -> None:
        self._loop: asyncio.AbstractEventLoop | None = None
        self._lock: asyncio.Lock | None = None

    def get(self) -> asyncio.Lock:
        loop = asyncio.get_running_loop()
        if self._lock is None or self._loop is not loop:
            self._loop = loop
            self._lock = asyncio.Lock()
        return self._lock
