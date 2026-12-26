const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const vercel = JSON.parse(fs.readFileSync('../vercel.json', 'utf8'));
const network = JSON.parse(fs.readFileSync('src/data/networkMap.json', 'utf8'));
const rows = JSON.parse(fs.readFileSync('../api/data/stations.snapshot.json', 'utf8')).results;
const template = fs
  .readFileSync('public/index.html', 'utf8')
  .replace('%WEB_TITLE%', 'Namma Metro')
  .replace('%LANG_ISO_CODE%', 'en');

let files;
let titles;
before(async () => {
  const { buildFiles } = await import('../scripts/build-pages.mjs');
  titles = await import('../src/seo/titles.ts');
  files = buildFiles(template, network, rows);
});

/** What Vercel does with a path: the routes in order, then the file. */
function resolve(pathname) {
  let current = pathname;
  let filesystem = false;
  for (const route of vercel.routes) {
    if (route.handle === 'filesystem') {
      filesystem = true;
      const file = current === '/' ? 'index.html' : current.slice(1);
      if (files.has(file)) return { file, status: 200 };
      continue;
    }
    if (route.has || route.continue) continue;
    const match = new RegExp(`^${route.src}$`).exec(current);
    if (!match) continue;
    const dest = route.dest.replace(/\$(\d)/g, (_all, group) => match[group] ?? '');
    if (!filesystem) return { file: dest, status: 200 };
    if (route.check && !files.has(dest.slice(1))) {
      current = dest;
      continue;
    }
    return { file: dest.slice(1), status: route.status ?? 200 };
  }
  return null;
}

const tag = (html, pattern) => [...html.matchAll(pattern)].map((match) => match[1]);

test('every station and line has a page, and the sitemap lists each page once', () => {
  for (const { code } of network.stations) assert.equal(resolve(`/station/${code}`).file, `station/${code}.html`);
  for (const { code } of network.lines) assert.equal(resolve(`/lines/${code}`).file, `lines/${code}.html`);
  const urls = tag(files.get('sitemap.xml'), /<loc>([^<]+)<\/loc>/g);
  assert.equal(new Set(urls).size, urls.length);
  assert.equal(urls.length, network.stations.length + network.lines.length + 6);
});

test('each page has one title, description and canonical, and no two share them', () => {
  const seen = { title: new Set(), description: new Set() };
  for (const [name, html] of files) {
    if (!name.endsWith('.html') || name === 'app.html' || name === '404.html') continue;
    if (/\/[a-z]/.test(name)) continue; // lower-case copies, checked below
    const title = tag(html, /<title>([^<]+)<\/title>/g);
    const description = tag(html, /<meta name="description" content="([^"]+)"/g);
    const canonical = tag(html, /<link rel="canonical" href="([^"]+)"/g);
    assert.deepEqual([title.length, description.length, canonical.length], [1, 1, 1], name);
    assert.ok(!seen.title.has(title[0]), `duplicate title ${title[0]}`);
    assert.ok(!seen.description.has(description[0]), `duplicate description in ${name}`);
    seen.title.add(title[0]);
    seen.description.add(description[0]);
    assert.equal(resolve(new URL(canonical[0]).pathname).file, name, 'the canonical URL must serve this file');
    assert.equal(tag(html, /<h1[^>]*>([^<]+)</g).length, 1, name);
    assert.ok(html.includes('serviceWorker'), `${name} lost the app`);
    assert.equal(JSON.parse(tag(html, /<script type="application\/ld\+json">(.*?)<\/script>/g)[0])['@context'], 'https://schema.org');
  }
});

test('links on the pages go to pages that exist', () => {
  for (const [name, html] of files) {
    for (const href of tag(html, /<a href="(\/[^"]*)"/g)) {
      if (href === '/api') continue;
      assert.equal(resolve(href)?.status, 200, `${name} links to ${href}`);
      assert.notEqual(resolve(href).file, 'app.html', `${name} links to ${href}`);
    }
  }
});

test('app-only screens work and stay out of search', () => {
  const paths = [
    '/journey/WHTM/KGWA', '/saved', '/saved/journey/WHTM/KGWA', '/saved/station/KGWA', '/settings',
    '/settings/appearance', '/appearance', '/search', '/search/station/KGWA', '/lines/station/KGWA', '/map/station/KGWA',
  ];
  for (const path of paths) assert.deepEqual(resolve(path), { file: 'app.html', status: 200 }, path);
  assert.ok(files.get('app.html').includes('content="noindex"'));
  assert.ok(files.get('app.html').includes('<div id="root"></div>'));
});

test('unknown paths are a 404 that still carries the app', () => {
  const paths = [
    '/nope', '/station/NOPE', '/lines/XX', '/wp-login.php', '/journey', '/journey/WHTM', '/journey/WHTM/KGWA/x',
    '/saved/anything', '/settings/nonsense', '/search/KGWA', '/map/station',
  ];
  for (const path of paths) {
    assert.deepEqual(resolve(path), { file: '404.html', status: 404 }, path);
  }
  assert.ok(files.get('404.html').includes('<div id="root"></div>'));
});

test('codes in lower case open the same page and point at the upper-case one', () => {
  for (const [path, canonical] of [['/station/kgwa', '/station/KGWA'], ['/lines/pl', '/lines/PL']]) {
    const { file, status } = resolve(path);
    assert.equal(status, 200, path);
    assert.ok(files.get(file).includes(`rel="canonical" href="https://blr-metro.tashif.codes${canonical}"`), path);
  }
  // Screens compare these codes with the catalog's, which are upper case.
  const linking = fs.readFileSync('src/navigation/linking.ts', 'utf8');
  for (const [, params, rest] of linking.matchAll(/'([^']*:\w+Code[^']*)'([^}]*)/g)) {
    assert.ok(rest.includes('parse:'), `${params} takes a code and doesn't upper-case it`);
  }
});

test('the API and its docs still reach Python', () => {
  for (const path of ['/api', '/api/v1/lines', '/api/docs', '/docs', '/openapi.json']) {
    assert.equal(resolve(path).file, '/api/index.py', path);
  }
});

test('the app sets the same title the static page has', () => {
  const page = (route, params) => titles.headForRoute(route, params, network.stations, network.lines);
  const cases = [
    ['index.html', page('Home')],
    ['map.html', page('MetroMap')],
    ['lines.html', page('Network')],
    ['station/KGWA.html', page('StationDetail', { stationCode: 'KGWA' })],
    ['lines/PL.html', page('LineStations', { lineCode: 'PL' })],
  ];
  for (const [file, head] of cases) assert.ok(files.get(file).includes(`<title>${head.title}</title>`), file);
  // Opening a tab for the first time names the tab, not the screen in it.
  assert.deepEqual(page('MapTab'), page('MetroMap'));
  assert.deepEqual(page('NetworkTab'), page('Network'));
  assert.deepEqual(
    page('HomeTab', { screen: 'StationDetail', params: { stationCode: 'KGWA' } }),
    page('StationDetail', { stationCode: 'KGWA' }),
  );
  const tabs = fs.readFileSync('src/navigation/linking.ts', 'utf8').match(/\w+Tab(?=: \{)/g);
  for (const tab of tabs) assert.ok(!page(tab).title.includes('Tab'), tab);
  assert.equal(page('JourneyResults', { fromCode: 'WHTM', toCode: 'KGWA' }).path, null);
});

test('robots.txt points at the sitemap and blocks nothing the app needs', () => {
  const robots = fs.readFileSync('public/robots.txt', 'utf8');
  assert.ok(robots.includes('Sitemap: https://blr-metro.tashif.codes/sitemap.xml'));
  assert.ok(!robots.includes('Disallow'));
});
