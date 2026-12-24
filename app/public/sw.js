/**
 * Service worker for the web build.
 *
 * It has two jobs. A browser will not offer to install a page unless a worker
 * handles its fetches, and the app has to survive a platform where the signal
 * drops the moment the train enters the tunnel.
 *
 * What gets cached follows what each response is worth offline. The shell and
 * the hashed bundles are safe to keep. Live metro data is not, since a stale
 * fare or a stale alert is worse than an error.
 */

const CACHE = 'namma-metro-v1';
// The app with no page content in it, so an offline deep link doesn't flash
// the text of the home page first.
const SHELL = '/app.html';
// Where the shell was kept before it had a file of its own.
const OLD_SHELL = '/';

/**
 * The site used to answer a missing script with a page and status 200, and
 * that page may still be stored under the script's address.
 */
function isScript(response) {
  return /javascript/.test(response.headers.get('content-type') || '');
}

/** Store a script the shell loads, unless a good copy is already here. */
async function storeScript(cache, file) {
  const stored = await cache.match(file);
  if (stored && isScript(stored)) return;
  const response = await fetch(file);
  if (!response.ok || !isScript(response)) throw new Error(`${file} is not a script`);
  await cache.put(file, response);
}

/**
 * Store the current shell together with the scripts it loads, scripts first. A
 * shell whose bundle isn't stored opens to a blank page offline, so if anything
 * here fails the previous shell and its bundle stay in use.
 */
async function storeShell() {
  const response = await fetch(new Request(SHELL, { cache: 'no-cache' }));
  if (!response.ok) return;
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const stored = await cache.match(SHELL);
  if (stored && (await stored.text()) === html) return;
  const files = Array.from(html.matchAll(/(?:src|href)="(\/_expo\/static\/[^"]+\.js)"/g), (match) => match[1]);
  await Promise.all(files.map((file) => storeScript(cache, file)));
  await cache.put(SHELL, response);
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    storeShell()
      // Failing here must not fail the install.
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/** Content-hashed by the exporter, so a hit is always the right file. */
function isImmutable(url) {
  return url.pathname.startsWith('/_expo/static/');
}

function isStaticAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/favicon.ico' ||
    url.pathname === '/manifest.webmanifest'
  );
}

async function cacheFirst(request) {
  const isUsable = (response) => !new URL(request.url).pathname.endsWith('.js') || isScript(response);
  const cached = await caches.match(request);
  if (cached && isUsable(cached)) return cached;

  const response = await fetch(request);
  if (response.ok && isUsable(response)) {
    const cache = await caches.open(CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

/** The stored app. Before there was a shell file, each visited page was kept. */
async function offlinePage(request, error) {
  const page = (await caches.match(SHELL)) || (await caches.match(request)) || (await caches.match(OLD_SHELL));
  if (page) return page;
  throw error;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // The app keeps its own copy of the catalogs and the journeys it planned,
  // and says so on screen. Caching the responses here as well would hand it
  // a stored payload with a success status, and it would present that as
  // live. These go straight to the network.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  if (isImmutable(url) || isStaticAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Every other path is a client-side route. Each page carries the same app,
  // so offline the stored shell can answer any of them. Visited pages aren't
  // stored: a new page kept without its bundle would open blank offline. A
  // visit is when a newer shell gets picked up, since this file rarely changes.
  if (request.mode === 'navigate') {
    const page = fetch(request);
    event.respondWith(page.catch((error) => offlinePage(request, error)));
    event.waitUntil(page.then(storeShell).catch(() => {}));
  }
});
