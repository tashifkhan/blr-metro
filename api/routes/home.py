"""The /api landing page and Swagger UI at /api/docs.

FastAPI's own Swagger and ReDoc stay at /docs and /redoc, which the app's
About screen links to. /api/docs is the same Swagger UI under the API path.
vercel.json marks all three noindex, so search results lead to /api.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from html import escape

from fastapi import APIRouter
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse

from core.cdn import DAY
from core.config import settings
from services.catalog import read_snapshot

WEB_APP = "https://blr-metro.tashif.codes"
FDROID = "https://tashif.codes/fdroid"
RELEASES = "https://github.com/tashifkhan/blr-metro/releases/latest"
SOURCE = "https://github.com/tashifkhan/blr-metro"

TITLE = "Namma Metro API: stations, routes and fares for Bengaluru"
DESCRIPTION = (
    "Free JSON API for Bengaluru's Namma Metro. Lines, stations with coordinates, "
    "routes, token and smart card fares, and service notices. No key needed."
)
# A deploy clears the CDN, so the page can stay there until the next one.
CACHE = f"public, max-age=300, s-maxage={DAY}, stale-while-revalidate={DAY}"


@dataclass(frozen=True)
class Endpoint:
    path: str
    example: str
    title: str
    detail: str
    cached: str


ENDPOINTS = [
    Endpoint("/api/v1/journeys/plan", "/api/v1/journeys/plan?from_station_code=WHTM&to_station_code=KGWA",
             "Route and fare",
             "Every stop, where to change, and token, smart card and group fares. "
             "Set <code>strategy</code> to <code>least-distance</code> or <code>minimum-interchange</code>.",
             "15 minutes"),
    Endpoint("/api/v1/lines", "/api/v1/lines", "All lines",
             "Names in English and Kannada, colours, end stations and station counts.", "1 hour"),
    Endpoint("/api/v1/lines/{line_code}/stations", "/api/v1/lines/PL/stations", "Stations on a line",
             "In travel order. Line codes are {line_codes}.", "1 hour"),
    Endpoint("/api/v1/stations/search", "/api/v1/stations/search?query=majestic", "Find a station",
             "Matches English or Kannada names. Leave <code>query</code> empty for every station.", "1 hour"),
    Endpoint("/api/v1/stations/{station_code}", "/api/v1/stations/KGWA", "One station",
             "Coordinates, lines, and whether you can change there.", "1 hour"),
    Endpoint("/api/v1/news", "/api/v1/news", "Service notices",
             "What BMRCL has published, with links to its PDFs.", "5 minutes"),
    Endpoint("/api/v1/maps", "/api/v1/maps", "Official maps",
             "BMRCL's map images. Add <code>/phase/file</code> or <code>/schematic/file</code> for the picture.", "1 day"),
    Endpoint("/api/v1/health", "/api/v1/health", "Health",
             "Whether the API is up, and where its station list came from.", "not cached"),
]

STYLE = """
:root {
  color-scheme: light dark;
  --bg: #fbf8fc; --panel: #ffffff; --ink: #1d1a20; --muted: #5f5866;
  --line: #e6e0ea; --accent: #7b2d8e; --on-accent: #ffffff; --code: #f3edf6;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #121014; --panel: #1b181e; --ink: #ece6ef; --muted: #a59dab;
    --line: #2e2a33; --accent: #d29ae2; --on-accent: #2a0f33; --code: #221e26;
  }
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--bg); color: var(--ink);
  font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
main, footer { max-width: 920px; margin: 0 auto; padding: 0 20px; }
a { color: var(--accent); text-underline-offset: 3px; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; border-radius: 6px; }
.hero { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 40px; align-items: center; padding: 56px 0 40px; }
h1 { font-size: clamp(34px, 6vw, 52px); line-height: 1.04; letter-spacing: -.025em; margin: 0 0 16px; text-wrap: balance; }
h2 { font-size: 24px; letter-spacing: -.01em; line-height: 1.2; margin: 0 0 6px; }
h3 { font-size: 17px; margin: 0; }
p { margin: 0 0 14px; color: var(--muted); max-width: 62ch; }
.lead { font-size: 18px; }
.hero svg { width: 100%; height: auto; display: block; }
section { padding: 36px 0; border-top: 1px solid var(--line); }
.buttons { display: flex; flex-wrap: wrap; gap: 10px; margin: 22px 0 0; }
.buttons a { padding: 11px 18px; border-radius: 999px; text-decoration: none; font-weight: 600;
  font-size: 15px; border: 1px solid var(--line); color: var(--ink); background: var(--panel); }
.buttons a.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
code, pre { font-family: var(--mono); font-size: 13.5px; }
p code { background: var(--code); padding: 2px 6px; border-radius: 6px; overflow-wrap: anywhere; }
pre { margin: 12px 0 0; padding: 16px; background: var(--code); border-radius: 12px; overflow: auto; max-height: 340px; line-height: 1.5; }
.endpoints { list-style: none; margin: 22px 0 0; padding: 0; }
.endpoints > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 20px; padding: 20px 0; border-top: 1px solid var(--line); }
.endpoints .path { grid-column: 1; overflow-wrap: anywhere; color: var(--accent); }
.endpoints p { grid-column: 1; margin: 4px 0 0; font-size: 15px; }
.endpoints .run { grid-column: 2; grid-row: 1 / span 2; align-self: start; padding: 9px 18px; min-height: 40px; border-radius: 999px;
  border: 1px solid var(--line); background: var(--panel); color: var(--ink); font-weight: 600; font-size: 14px; text-decoration: none; }
.endpoints .run:hover, .buttons a:hover { border-color: var(--accent); }
.endpoints pre { grid-column: 1 / -1; }
table { border-collapse: collapse; width: 100%; font-size: 15px; margin-top: 12px; }
th, td { text-align: left; padding: 10px 14px 10px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
td { color: var(--muted); }
footer { padding: 28px 20px 64px; font-size: 14px; }
@media (max-width: 720px) {
  .hero { grid-template-columns: 1fr; gap: 28px; padding-top: 36px; }
  .hero svg { max-width: 260px; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
"""

# Run links are ordinary links to the JSON. This shows the answer in place.
SCRIPT = """
document.querySelectorAll('.run').forEach(function (link) {
  link.addEventListener('click', async function (event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    var item = link.closest('li');
    var out = item.querySelector('pre');
    if (!out) {
      out = document.createElement('pre');
      out.tabIndex = 0;
      out.setAttribute('role', 'region');
      out.setAttribute('aria-live', 'polite');
      out.setAttribute('aria-label', 'Response');
      item.append(out);
    }
    out.textContent = 'Loading';
    var started = performance.now();
    try {
      var response = await fetch(link.href);
      var body = await response.json();
      out.textContent = response.status + ' in ' + Math.round(performance.now() - started) + ' ms\\n\\n' + JSON.stringify(body, null, 2);
    } catch (error) {
      out.textContent = 'The request failed. Check your connection and try again.';
    }
  });
});
"""

SAMPLE = """{
  "code": "KGWA",
  "name": "Nadaprabhu Kempegowda Station, Majestic",
  "interchange": true,
  "lines": [
    { "line_code": "PL", "line_name": "Purple Line" },
    { "line_code": "GL", "line_name": "Green Line" }
  ]
}"""


def network_svg(catalog, width: int = 300, height: int = 330) -> str:
    """The real network, drawn from station coordinates."""

    placed = [s for s in catalog.stations.values() if s.latitude and s.longitude]
    lats = [s.latitude for s in placed]
    lngs = [s.longitude for s in placed]
    pad = 10
    scale = min(
        (width - 2 * pad) / (max(lngs) - min(lngs)),
        (height - 2 * pad) / (max(lats) - min(lats)),
    )

    def at(station) -> str:
        x = pad + (station.longitude - min(lngs)) * scale
        y = pad + (max(lats) - station.latitude) * scale
        return f"{x:.0f},{y:.0f}"

    paths = "".join(
        f'<polyline points="{" ".join(at(s) for s in line.stations if s.latitude and s.longitude)}" '
        f'stroke="{line.color_hex or "#888888"}"/>'
        for line in catalog.lines
    )
    dots = "".join(
        '<circle cx="{}" cy="{}" r="6"/>'.format(*at(s).split(",")) for s in placed if s.interchange
    )
    drawn = pad * 2 + (max(lats) - min(lats)) * scale
    label = f"Map of the {len(catalog.lines)} Namma Metro lines"
    return (
        f'<svg viewBox="0 0 {width} {drawn:.0f}" role="img" aria-label="{label}">'
        f'<g fill="none" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">{paths}</g>'
        f'<g fill="var(--bg)" stroke="var(--ink)" stroke-width="3">{dots}</g></svg>'
    )


def structured_data() -> str:
    graph = [
        {
            "@type": "WebAPI",
            "name": "Namma Metro API",
            "description": DESCRIPTION,
            "url": f"{WEB_APP}/api",
            "documentation": f"{WEB_APP}/api/docs",
            "provider": {"@type": "Organization", "name": "tashif.codes", "url": "https://tashif.codes"},
        },
        {
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Namma Metro", "item": f"{WEB_APP}/"},
                {"@type": "ListItem", "position": 2, "name": "API", "item": f"{WEB_APP}/api"},
            ],
        },
    ]
    return json.dumps({"@context": "https://schema.org", "@graph": graph}).replace("<", "\\u003c")


@lru_cache(maxsize=1)
def landing_html() -> str:
    # The checked-in list, so the page never waits for BMRCL.
    catalog = read_snapshot()
    codes = ", ".join(f"<code>{line.code}</code> ({line.name.removesuffix(' Line')})" for line in catalog.lines)
    endpoints = "\n".join(
        f"""      <li>
        <h3>{item.title}</h3>
        <a class="run" href="{escape(item.example)}" aria-label="Run: {item.title}">Run</a>
        <code class="path">GET {item.path}</code>
        <p>{item.detail.replace("{line_codes}", codes)}</p>
      </li>"""
        for item in ENDPOINTS
    )
    lifetimes = "\n".join(
        f"        <tr><td><code>{item.path}</code></td><td>{item.cached}</td></tr>" for item in ENDPOINTS
    )
    url = f"{WEB_APP}/api"
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{TITLE}</title>
<meta name="description" content="{DESCRIPTION}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{TITLE}">
<meta property="og:description" content="{DESCRIPTION}">
<meta property="og:url" content="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Namma Metro">
<meta property="og:image" content="{WEB_APP}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico">
<script type="application/ld+json">{structured_data()}</script>
<style>{STYLE}</style>
</head>
<body>
<main>
  <header class="hero">
    <div>
      <h1>Namma Metro API</h1>
      <p class="lead">Lines, stations, routes and fares for Bengaluru's metro, as JSON. It's free and needs no key.
      {len(catalog.stations)} stations on {len(catalog.lines)} lines.</p>
      <div class="buttons">
        <a class="primary" href="#endpoints">See the endpoints</a>
        <a href="/api/docs">Swagger UI</a>
        <a href="/openapi.json">openapi.json</a>
      </div>
    </div>
    {network_svg(catalog)}
  </header>

  <section aria-labelledby="start">
    <h2 id="start">Make a request</h2>
    <p>Look up a station by its code. Search by name first if you don't know the code.</p>
    <pre tabindex="0" role="region" aria-label="Example request"><code>curl {WEB_APP}/api/v1/stations/KGWA</code></pre>
    <pre tabindex="0" role="region" aria-label="Example response, shortened"><code>{escape(SAMPLE, quote=False)}</code></pre>
    <p style="margin-top:12px">This response is shortened. The real one adds Kannada names, coordinates, colours and the station's position on each line.</p>
  </section>

  <section aria-labelledby="endpoints">
    <h2 id="endpoints">Endpoints</h2>
    <p>Run shows the live answer here. Every response is JSON except the map pictures.</p>
    <ul class="endpoints">
{endpoints}
    </ul>
  </section>

  <section aria-labelledby="errors">
    <h2 id="errors">Errors</h2>
    <p>Errors share one shape: <code>{{"detail": "...", "upstream_status_code": null}}</code></p>
    <table>
      <tr><th scope="col">Status</th><th scope="col">Meaning</th></tr>
      <tr><td><code>400</code></td><td>The two stations are the same.</td></tr>
      <tr><td><code>404</code></td><td>No station, line or map has that code.</td></tr>
      <tr><td><code>422</code></td><td>A parameter is missing or invalid. FastAPI's own format, with a list in <code>detail</code>.</td></tr>
      <tr><td><code>502</code></td><td>BMRCL's site failed. <code>upstream_status_code</code> is what it answered, when it did.</td></tr>
    </table>
  </section>

  <section aria-labelledby="fresh">
    <h2 id="fresh">How fresh the data is</h2>
    <p>Fares and notices come from BMRCL's public site. Station lists do too, with a saved copy for when it's down.
    Routes are worked out here from the order of stations. Travel times and first or last trains aren't available, because BMRCL doesn't publish them there.</p>
    <p>While BMRCL's station list can't be read, station and route answers are cached for one minute instead.</p>
    <table>
      <tr><th scope="col">Endpoint</th><th scope="col">Cached for</th></tr>
{lifetimes}
    </table>
  </section>

  <section aria-labelledby="app">
    <h2 id="app">There's an app for this.</h2>
    <p>The Namma Metro app runs on this API: plan a trip, see fares, find the station nearest you, and browse the network map.</p>
    <div class="buttons">
      <a class="primary" href="{WEB_APP}">Open the web app</a>
      <a href="{FDROID}">Android on F-Droid</a>
      <a href="{RELEASES}">Android APK</a>
    </div>
  </section>
</main>
<footer>
  <p>Not run by BMRCL. When their site changes or goes down, answers here can be wrong until it's fixed.
  <a href="{SOURCE}">Source on GitHub</a>. <a href="/redoc">ReDoc</a>.</p>
</footer>
<script>{SCRIPT}</script>
</body>
</html>
"""


router = APIRouter(include_in_schema=False)


@router.get("/api", response_class=HTMLResponse)
@router.get("/api/", response_class=HTMLResponse)
async def landing() -> HTMLResponse:
    return HTMLResponse(landing_html(), headers={"Cache-Control": CACHE})


@router.get("/api/docs", response_class=HTMLResponse)
async def swagger() -> HTMLResponse:
    return get_swagger_ui_html(openapi_url="/openapi.json", title=f"{settings.app_name} - Swagger UI")
