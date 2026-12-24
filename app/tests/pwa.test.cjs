const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const manifest = JSON.parse(fs.readFileSync('public/manifest.webmanifest', 'utf8'));
const html = fs.readFileSync('public/index.html', 'utf8');
const hook = fs.readFileSync('src/hooks/usePwaInstall.ts', 'utf8');

test('manifest carries what a browser needs before it will offer an install', () => {
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name);

  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes('192x192'), 'needs a 192px icon');
  assert.ok(sizes.includes('512x512'), 'needs a 512px icon');
  assert.ok(
    manifest.icons.some((icon) => icon.purpose === 'maskable'),
    'needs a maskable icon, or Android shrinks the one it has onto a blob',
  );
});

test('every icon the manifest names is actually shipped', () => {
  const referenced = [
    ...manifest.icons.map((icon) => icon.src),
    ...manifest.shortcuts.flatMap((shortcut) => shortcut.icons.map((icon) => icon.src)),
  ];
  for (const src of new Set(referenced)) {
    assert.ok(fs.existsSync(path.join('public', src)), `${src} is missing from public/`);
  }
});

test('shortcuts point at routes the navigator actually has', () => {
  const linking = fs.readFileSync('src/navigation/linking.ts', 'utf8');
  for (const shortcut of manifest.shortcuts) {
    const segment = shortcut.url.replace(/^\//, '');
    assert.ok(linking.includes(`'${segment}'`), `no route for ${shortcut.url}`);
  }
});

test('the html template still lets Expo fill it in and the app mount', () => {
  // The exporter substitutes these two and appends the bundle script. Losing
  // the root element would ship a page that renders nothing at all.
  assert.ok(html.includes('%WEB_TITLE%'));
  assert.ok(html.includes('%LANG_ISO_CODE%'));
  assert.ok(html.includes('id="root"'));
});

test('the html paints a dark canvas before the bundle loads', () => {
  // iOS Safari/Chrome show a white home-indicator strip unless the document
  // canvas and color-scheme follow the theme on first paint.
  assert.ok(html.includes('name="color-scheme"'));
  assert.match(html, /prefers-color-scheme:\s*dark/);
  assert.ok(html.includes("localStorage.getItem('dmrc:appSettings')"));
  assert.ok(html.includes("id = 'app-browser-chrome'"));
});

function runCanvasBoot({ osDark, stored }) {
  const match = html.match(
    /\(function \(\) \{\s*\/\/ Paint the canvas[\s\S]*?\}\)\(\);/,
  );
  assert.ok(match, 'the canvas boot script is missing');

  const root = { style: {} };
  const created = [];
  vm.runInNewContext(match[0], {
    window: {
      matchMedia: () => ({ matches: osDark }),
    },
    localStorage: {
      getItem: () => (stored ? JSON.stringify(stored) : null),
    },
    document: {
      documentElement: root,
      createElement: (tag) => {
        const el = { id: '', textContent: '', tag };
        created.push(el);
        return el;
      },
      head: { appendChild: () => {} },
    },
  });
  return { root, created };
}

test('the canvas boot script follows a stored dark theme on a light OS', () => {
  const { root, created } = runCanvasBoot({
    osDark: false,
    stored: { themeMode: 'dark' },
  });

  assert.equal(root.style.colorScheme, 'dark');
  assert.equal(root.style.backgroundColor, '#0e0d0d');
  assert.equal(created[0].id, 'app-browser-chrome');
  assert.match(created[0].textContent, /color-scheme:dark/);
});

test('the canvas boot script follows a stored light theme on a dark OS', () => {
  const { root, created } = runCanvasBoot({
    osDark: true,
    stored: { themeMode: 'light' },
  });

  assert.equal(root.style.colorScheme, 'light');
  assert.equal(root.style.backgroundColor, '#f6f1e9');
  assert.match(created[0].textContent, /color-scheme:light/);
});

test('the canvas boot script keeps a saved Material background', () => {
  const { root } = runCanvasBoot({ osDark: false, stored: { uiStyle: 'material' } });
  assert.equal(root.style.backgroundColor, '#FDFCFF');
});

test('the html links the manifest and the touch icon it ships', () => {
  assert.ok(html.includes('rel="manifest" href="/manifest.webmanifest"'));

  const appleIcon = html.match(/rel="apple-touch-icon" href="([^"]+)"/);
  assert.ok(appleIcon, 'no apple-touch-icon link');
  assert.ok(fs.existsSync(path.join('public', appleIcon[1])));
});

test('the install prompt is stashed under the key the hook reads back', () => {
  const stashed = html.match(/window\.(__\w+)\s*=\s*event/);
  assert.ok(stashed, 'the beforeinstallprompt event is never stashed');
  assert.ok(hook.includes(`'${stashed[1]}'`), `usePwaInstall does not read ${stashed[1]}`);

  const notified = html.match(/new Event\('([\w-]+)'\)/);
  assert.ok(notified, 'nothing tells the app a prompt arrived');
  assert.ok(hook.includes(`'${notified[1]}'`), `usePwaInstall does not listen for ${notified[1]}`);

  // Without this, the browser shows its own install bar next to the app's.
  assert.ok(html.includes('event.preventDefault()'));
});

test('the worker is registered off the Metro dev ports only', () => {
  assert.ok(html.includes("navigator.serviceWorker.register('/sw.js')"));
  assert.ok(html.includes("'8081'"), 'the Metro dev port is not excluded');
});

function loadWorker() {
  const handlers = {};
  const origin = 'https://blr-metro.tashif.codes';
  const stored = new Map();

  const cache = {
    match: async (request) => stored.get(request.url ?? request) ?? undefined,
    put: async (request, response) => stored.set(request.url ?? request, response),
    add: async () => {},
  };
  const caches = {
    open: async () => cache,
    match: async (request) => cache.match(request),
    keys: async () => [],
    delete: async () => true,
  };

  const context = {
    self: {
      addEventListener: (type, handler) => handlers[type] = handler,
      location: { origin },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches,
    fetch: async () => ({ ok: true, clone: () => ({}), from: 'network' }),
    URL,
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
  };

  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), context);
  return {
    handlers,
    stored,
    origin,
    /** Returns what the worker answered with, or null if it stood aside. */
    handle(request) {
      let responded = null;
      handlers.fetch({ request, respondWith: (value) => responded = value, waitUntil: () => {} });
      return responded;
    },
  };
}

test('the worker handles fetches, or it is not installable at all', () => {
  const { handlers } = loadWorker();
  for (const type of ['install', 'activate', 'fetch']) {
    assert.equal(typeof handlers[type], 'function', `no ${type} handler`);
  }
});

test('live metro data is never answered from the cache', async () => {
  const worker = loadWorker();

  for (const pathname of ['/api', '/api/v1/dmrc/lines', '/api/v2/journeys/plan']) {
    worker.stored.set(`${worker.origin}${pathname}`, { from: 'cache' });
    const answer = worker.handle({ method: 'GET', mode: 'cors', url: worker.origin + pathname });
    assert.equal(answer, null, `${pathname} was answered by the worker`);
  }
});

test('non-GET requests and other origins are left alone', () => {
  const worker = loadWorker();

  assert.equal(
    worker.handle({ method: 'POST', mode: 'cors', url: `${worker.origin}/api/v1/dmrc/lines` }),
    null,
  );
  assert.equal(
    worker.handle({ method: 'GET', mode: 'navigate', url: 'https://tashif.codes/download/blr-metro' }),
    null,
  );
});

test('hashed bundles come from the cache, navigations from the network', async () => {
  const worker = loadWorker();
  const bundle = `${worker.origin}/_expo/static/js/web/index-abc123.js`;
  worker.stored.set(bundle, { from: 'cache', headers: new Map([['content-type', 'text/javascript']]) });

  const asset = await worker.handle({ method: 'GET', mode: 'no-cors', url: bundle });
  assert.equal(asset.from, 'cache');

  const page = await worker.handle({ method: 'GET', mode: 'navigate', url: `${worker.origin}/map` });
  assert.equal(page.from, 'network');
});

test('an offline navigation falls back to the cached shell', async () => {
  const worker = loadWorker();
  worker.stored.set('/app.html', { from: 'shell' });

  // Every page carries the same app, so the cached shell
  // can answer a deep link that was never opened online.
  const answer = await offlineNavigate(worker, `${worker.origin}/lines/RED`);
  assert.equal(answer.from, 'shell');
});

/** Re-runs the worker with a network that always fails. */
function offlineNavigate(worker, url) {
  const stored = worker.stored;
  const handlers = {};
  const context = {
    self: {
      addEventListener: (type, handler) => handlers[type] = handler,
      location: { origin: worker.origin },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => ({ put: async () => {}, add: async () => {} }),
      match: async (request) => stored.get(request.url ?? request) ?? undefined,
      keys: async () => [],
      delete: async () => true,
    },
    fetch: async () => {
      throw new Error('offline');
    },
    URL,
    Request: class {
      constructor(value) {
        this.url = value;
      }
    },
  };

  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), context);

  let responded = null;
  handlers.fetch({
    request: { method: 'GET', mode: 'navigate', url },
    respondWith: (value) => responded = value,
    waitUntil: () => {},
  });
  return responded;
}

const page = (body, type = 'text/html') => ({
  ok: true, body, headers: new Map([['content-type', type]]), text: async () => body, clone() { return this; },
});

/**
 * Installs the worker over what an earlier version stored, then opens each of
 * `visits`. Resolves to the store and what the last visit was answered with.
 */
async function upgrade({ stored, responses, visits = [] }) {
  const handlers = {};
  const key = (request) => request.url ?? request;
  const get = async (request) => {
    const body = responses[key(request)];
    if (body === undefined) throw new Error('offline');
    return page(body, /\.js$/.test(key(request)) ? 'text/javascript' : 'text/html');
  };
  const cache = {
    match: async (request) => stored.get(key(request)),
    put: async (request, response) => void stored.set(key(request), response),
    add: async (request) => void stored.set(key(request), await get(request)),
  };
  const context = {
    self: {
      addEventListener: (type, handler) => handlers[type] = handler,
      location: { origin: 'https://blr-metro.tashif.codes' },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      match: cache.match,
      keys: async () => ['namma-metro-v1'],
      delete: async () => stored.clear(),
    },
    fetch: get,
    URL,
    Request: class {
      constructor(url) {
        this.url = url;
      }
    },
  };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), context);
  for (const type of ['install', 'activate']) {
    let work;
    handlers[type]({ waitUntil: (promise) => work = promise });
    await work;
  }
  let answer;
  for (const { path, online } of visits) {
    if (online) Object.assign(responses, online);
    else for (const name of Object.keys(responses)) delete responses[name];
    const work = [];
    handlers.fetch({
      request: { method: 'GET', mode: 'navigate', url: `https://blr-metro.tashif.codes${path}` },
      respondWith: (promise) => work.push(promise),
      waitUntil: (promise) => work.push(promise),
    });
    [answer] = await Promise.all(work);
  }
  return { stored, answer };
}

const NEW_BUNDLE = '/_expo/static/js/web/index-new.js';
const NEW_SHELL = `<script src="${NEW_BUNDLE}" defer></script>`;
const before = () => new Map([['/', page('old shell')], ['/_expo/static/js/web/index-old.js', page('old bundle', 'text/javascript')]]);

test('an update stores the new shell with the bundle it needs', async () => {
  const { stored } = await upgrade({ stored: before(), responses: { '/app.html': NEW_SHELL, [NEW_BUNDLE]: 'new bundle' } });
  assert.equal(stored.get('/app.html').body, NEW_SHELL);
  assert.equal(stored.get(NEW_BUNDLE).body, 'new bundle');
});

test('an update that loses signal keeps the old shell and bundle working', async () => {
  const { stored } = await upgrade({ stored: before(), responses: { '/app.html': NEW_SHELL } });
  assert.equal(stored.get('/app.html'), undefined, 'a shell without its bundle opens to a blank page');
  assert.equal(stored.get('/').body, 'old shell');
  assert.equal(stored.get('/_expo/static/js/web/index-old.js').body, 'old bundle');
});

test('the old shell still answers offline until the new one is stored', async () => {
  const worker = loadWorker();
  worker.stored.set('/', { from: 'old shell' });
  assert.equal((await offlineNavigate(worker, `${worker.origin}/lines/PL`)).from, 'old shell');
});

test('signal lost between a new page and its bundle leaves the working app in place', async () => {
  const url = 'https://blr-metro.tashif.codes/';
  const { stored, answer } = await upgrade({
    stored: before(),
    responses: { '/app.html': NEW_SHELL, [NEW_BUNDLE]: 'new bundle' },
    visits: [
      // The next deploy: the page and shell arrive, their bundle doesn't.
      { path: '/', online: { [url]: 'newer page', '/app.html': '<script src="/_expo/static/js/web/index-newer.js"></script>' } },
      { path: '/' },
    ],
  });
  assert.equal(answer.body, NEW_SHELL);
  assert.equal(stored.get(NEW_BUNDLE).body, 'new bundle');
  assert.equal(stored.get(url), undefined, 'a visited page must not be stored without its bundle');
});

test('a visit after a deploy picks up the newer shell and its bundle', async () => {
  const newer = '<script src="/_expo/static/js/web/index-newer.js"></script>';
  const { stored } = await upgrade({
    stored: before(),
    responses: { '/app.html': NEW_SHELL, [NEW_BUNDLE]: 'new bundle' },
    visits: [{
      path: '/lines',
      online: {
        'https://blr-metro.tashif.codes/lines': 'a page',
        '/app.html': newer,
        '/_expo/static/js/web/index-newer.js': 'newer bundle',
      },
    }],
  });
  assert.equal(stored.get('/app.html').body, newer);
  assert.equal(stored.get('/_expo/static/js/web/index-newer.js').body, 'newer bundle');
});

test('a page stored under the bundle address is replaced before the shell is kept', async () => {
  const stored = before().set(NEW_BUNDLE, page('<!DOCTYPE html>'));
  await upgrade({ stored, responses: { '/app.html': NEW_SHELL, [NEW_BUNDLE]: 'new bundle' } });
  assert.equal(stored.get(NEW_BUNDLE).body, 'new bundle');
  assert.equal(stored.get('/app.html').body, NEW_SHELL);
});
