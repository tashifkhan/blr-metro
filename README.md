# Namma Metro

A journey planner for Bengaluru, built with Expo and FastAPI. Station names and fares come from the public BMRCL service. The API computes routes from line order.

- [Open the app](https://blr-metro.tashif.codes)
- [API documentation](https://blr-metro.tashif.codes/docs)
- [Source](https://github.com/tashifkhan/blr-metro)

The app has station search, line lists, an interactive network map, journey planning, Kannada station names, and BMRCL notices. Fares include token, smart card peak, smart card off-peak, and group tickets. It keeps saved catalogs and journeys for offline use and marks cached answers on screen.

BMRCL does not return travel times, first or last trains, gates, or platforms through this API. The app leaves those fields empty. Station lists have a checked-in fallback. Fare requests require the live BMRCL service.

## Run locally

Start the API:

```bash
cd api
uv sync --group dev
uv run uvicorn main:app --reload --port 8091
```

Start the app in another terminal:

```bash
cd app
bun install
EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8091 bun run web
```

For a physical device, use your computer's LAN address in `app/.env`, then run `bun run start`.

## Verify

```bash
cd api
uv run pytest -q
cd ../app
bunx tsc --noEmit
bun run build:web
```

## Deploy to Vercel

Deploy from the repository root:

```bash
bunx vercel link --project blr-metro
bunx vercel --prod
```

`vercel.json` builds the Expo site in `app/` and the Python function in `api/`. API paths and Swagger documentation reach FastAPI before the site fallback. Other known page URLs load the app, including direct links to a station or journey. Unknown ones answer 404. The browser calls `/api/v1` on the same domain, so no API URL environment variable is needed on Vercel.

After the export, `app/scripts/build-pages.mjs` writes an HTML page for each station, line and main screen, plus `sitemap.xml`. Each has its own title and the station facts as text, for search engines and for riders on slow connections. The app replaces the text once it loads. A new route in `app/src/navigation/linking.ts` also needs an entry in `vercel.json`, or it answers 404.

Cloudflare DNS points `blr-metro.tashif.codes` to the Vercel project through a DNS-only CNAME. Vercel serves HTTPS for the app and API. The `blr-metro.vercel.app` address also works.

The GitHub repository connects to the Vercel project. Pushes to `main` deploy to production. Other branches get preview deployments.

## Android release

Pushing a `v*` tag runs `.github/workflows/release.yml`. It type-checks and tests the app, then builds an APK on EAS with the `github-release` profile in `app/eas.json`. It attaches `NammaMetro-<tag>.apk` to a GitHub release, with notes taken from that version's section of `CHANGELOG.md`. Last, it starts the F-Droid publish on `tashifkhan/tashif.codes`.

The workflow needs two repository secrets:

- `EXPO_TOKEN`, an Expo access token for the `khan_tashif` account.
- `TASHIF_CODES_WORKFLOW_TOKEN`, a GitHub token with Actions read and write on `tashifkhan/tashif.codes`. The run fails without it, so a release can't skip F-Droid and still pass.

To cut a release, bump `version` in `app/app.json` and `app/package.json`, add the section to `CHANGELOG.md`, then push the tag:

```bash
git tag v1.0.1
git push origin v1.0.1
```

EAS keeps the signing key and raises `versionCode` on each build. Install from F-Droid by adding `https://tashif.codes/fdroid/repo`, or take the APK from the [latest release](https://github.com/tashifkhan/blr-metro/releases/latest).

## Repository

- `api/` contains the BMRCL client, station catalog, route graph, fare cache, and tests.
- `app/` contains the Expo app and the web install manifest.
- `docs/bmrc-api.md` records the upstream API contract.
- `app/worker/` is an optional Cloudflare deployment path for an externally hosted API.

The app adapts the MIT-licensed [Delhi NCR Metro app](https://github.com/tashifkhan/delhi-metro).

## License

[MIT](LICENSE).
