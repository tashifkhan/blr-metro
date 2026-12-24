"""Cache-Control for Vercel's CDN, set per endpoint.

Vercel only stores a function's response when it carries `s-maxage`. The CDN
answers repeat requests without starting Python, and strips the CDN-only
directives before the response reaches the caller. Error responses are built by
the exception handlers and never get these headers, so they are not stored.
"""

from fastapi import Response

HOUR = 3600
DAY = 24 * HOUR

# Lines and stations change when a new stretch opens, a few times a year.
CATALOG = f"public, max-age=300, s-maxage={HOUR}, stale-while-revalidate={DAY}, stale-if-error={DAY}"
# BMRCL was unreachable, so this is an older list. Look again soon.
CATALOG_DEGRADED = "public, max-age=0, s-maxage=60"
# Same 15 minutes as the in-process fare cache. A stale fare is worse than an
# error, so nothing older is ever served.
FARE = "public, max-age=0, s-maxage=900"
# Service notices. Five minutes, and never stale.
NEWS = "public, max-age=0, s-maxage=300"
MAP_LIST = f"public, max-age={HOUR}, s-maxage={DAY}"
MAP_FILE = f"public, max-age={HOUR}, s-maxage={DAY}, stale-while-revalidate={7 * DAY}, stale-if-error={7 * DAY}"


def catalog_policy(response: Response, degraded: bool) -> None:
    response.headers["Cache-Control"] = CATALOG_DEGRADED if degraded else CATALOG
