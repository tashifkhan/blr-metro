const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('pages name the map chunk and the icon font for the service worker', async () => {
  const { listLater } = await import('../scripts/list-later-files.mjs');
  const files = ['/_expo/static/js/web/mapScreens-abc123.js', '/assets/assets/fonts/ionicons.abc123.ttf'];
  const html = listLater(fs.readFileSync('public/index.html', 'utf8'), files);
  const listed = Array.from(html.matchAll(/(?:src|href)="(\/(?:_expo\/static|assets)\/[^"]+)"/g), (match) => match[1]);
  assert.deepEqual(listed, files);
  assert.ok(!/rel="(?:prefetch|preload)"/.test(html), 'a prefetch slows a link straight to the map');
});

test('every screen the web build defers is in that one chunk', () => {
  const deferred = fs.readFileSync('src/screens/deferred.web.tsx', 'utf8');
  assert.deepEqual(deferred.match(/import\('[^']+'\)/g).filter((name) => !name.includes('typeof')), [
    "import('./mapScreens')",
    "import('./mapScreens')",
  ]);
});
