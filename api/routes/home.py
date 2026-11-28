"""The /api landing page and Swagger UI at /api/docs.

FastAPI's own Swagger and ReDoc stay at /docs and /redoc, which the app's
About screen links to. /api/docs is the same Swagger UI under the API path.
"""

from fastapi import APIRouter
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse

from core.config import settings

WEB_APP = "https://blr-metro.tashif.codes"
FDROID = "https://tashif.codes/fdroid"
RELEASES = "https://github.com/tashifkhan/blr-metro/releases/latest"
SOURCE = "https://github.com/tashifkhan/blr-metro"

ENDPOINTS = [
    ("/api/v1/lines", "Every line, in order"),
    ("/api/v1/lines/PL/stations", "Stations on one line"),
    ("/api/v1/stations/search?query=majestic", "Find a station by name"),
    ("/api/v1/stations/KGWA", "One station, with coordinates"),
    ("/api/v1/journeys/plan?from_station_code=WHTM&to_station_code=KGWA", "Route and fare"),
    ("/api/v1/news", "BMRCL notices"),
    ("/api/v1/maps", "Official network maps"),
    ("/api/v1/health", "Is the API up"),
]

PAGE = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>Namma Metro API</title>
<style>
:root {{
  --bg: #fbf8fc; --panel: #ffffff; --ink: #1d1a20; --muted: #5f5866;
  --line: #e6e0ea; --accent: #7b2d8e; --on-accent: #ffffff;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}}
@media (prefers-color-scheme: dark) {{
  :root {{
    --bg: #121014; --panel: #1b181e; --ink: #ece6ef; --muted: #a59dab;
    --line: #2e2a33; --accent: #d29ae2; --on-accent: #2a0f33;
  }}
}}
* {{ box-sizing: border-box; }}
body {{
  margin: 0; background: var(--bg); color: var(--ink);
  font: 16px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
}}
main {{ max-width: 720px; margin: 0 auto; padding: 40px 16px 64px; }}
h1 {{ font-size: 28px; line-height: 1.2; margin: 0 0 8px; }}
h2 {{ font-size: 15px; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); margin: 36px 0 12px; }}
p {{ margin: 0 0 12px; color: var(--muted); }}
a {{ color: var(--accent); }}
.app {{
  background: var(--panel); border: 1px solid var(--line); border-left: 4px solid var(--accent);
  border-radius: 12px; padding: 18px 18px 8px; margin-top: 24px;
}}
.app strong {{ color: var(--ink); }}
.buttons {{ display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 10px; }}
.buttons a {{
  display: inline-block; padding: 9px 14px; border-radius: 999px; text-decoration: none;
  border: 1px solid var(--line); color: var(--ink); font-weight: 600; font-size: 14px;
}}
.buttons a.primary {{ background: var(--accent); border-color: var(--accent); color: var(--on-accent); }}
ul {{ list-style: none; margin: 0; padding: 0; }}
li {{ border-top: 1px solid var(--line); padding: 10px 0; }}
li:last-child {{ border-bottom: 1px solid var(--line); }}
code {{ font-family: var(--mono); font-size: 13.5px; word-break: break-all; }}
li span {{ display: block; color: var(--muted); font-size: 14px; }}
footer {{ margin-top: 36px; font-size: 14px; color: var(--muted); }}
</style>
</head>
<body>
<main>
  <h1>Namma Metro API</h1>
  <p>Lines, stations, fares and routes for Bengaluru's Namma Metro. Station lists and
  fares come from BMRCL's public site; routes are worked out here.</p>

  <section class="app" aria-labelledby="app-heading">
    <p id="app-heading"><strong>There's an app for this.</strong> The Namma Metro app runs on
    this API: plan a trip, see fares, find the station nearest you, and browse the network map.</p>
    <div class="buttons">
      <a class="primary" href="{web_app}">Open the web app</a>
      <a href="{fdroid}">Android on F-Droid</a>
      <a href="{releases}">Android APK</a>
    </div>
    <p>The web app installs from your browser's menu and works offline once installed.</p>
  </section>

  <h2>Docs</h2>
  <div class="buttons">
    <a class="primary" href="/api/docs">Swagger UI</a>
    <a href="/redoc">ReDoc</a>
    <a href="/openapi.json">openapi.json</a>
  </div>

  <h2>Try it</h2>
  <ul>
{endpoints}
  </ul>

  <footer>
    Not run by BMRCL. When their site changes or goes down, answers here can be wrong until
    it's fixed. <a href="{source}">Source on GitHub</a>.
  </footer>
</main>
</body>
</html>
"""


def landing_html() -> str:
    endpoints = "\n".join(
        f'    <li><a href="{path}"><code>GET {path}</code></a><span>{label}</span></li>'
        for path, label in ENDPOINTS
    ).replace("&", "&amp;")
    return PAGE.format(
        web_app=WEB_APP,
        fdroid=FDROID,
        releases=RELEASES,
        source=SOURCE,
        endpoints=endpoints,
    )


router = APIRouter(include_in_schema=False)


@router.get("/api", response_class=HTMLResponse)
@router.get("/api/", response_class=HTMLResponse)
async def landing() -> HTMLResponse:
    return HTMLResponse(landing_html())


@router.get("/api/docs", response_class=HTMLResponse)
async def swagger() -> HTMLResponse:
    return get_swagger_ui_html(openapi_url="/openapi.json", title=f"{settings.app_name} - Swagger UI")
