/**
 * Names the map screens' chunk and the icon font in every exported page.
 *
 * Expo only lists the scripts a page starts with, and the service worker reads
 * that list to decide what to store with the app. Without this the results,
 * station, map and alerts screens, and the icons, could be missing offline.
 *
 * Browsers ignore a `rel` they don't know. `prefetch` would fetch the chunk at
 * the lowest priority, and a link straight to the map took a second longer.
 *
 * Runs after `build:web`, as `postbuild:web`, so it covers any page that build
 * adds.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function listLater(html, files) {
  const links = files.map((file) => `<link rel="loaded-later" href="${file}" />`).join('');
  return html.replace('</head>', `${links}</head>`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const find = (folder, pattern) => {
    const names = fs.readdirSync(path.join(dist, folder)).filter((name) => pattern.test(name));
    if (names.length !== 1) throw new Error(`Expected one ${pattern} in ${folder}, found ${names.length}`);
    return `/${folder}/${names[0]}`;
  };
  const files = [
    find('_expo/static/js/web', /^mapScreens-\w+\.js$/),
    find('assets/assets/fonts', /^ionicons\.\w+\.ttf$/),
  ];

  const pages = fs.readdirSync(dist, { recursive: true }).filter((name) => name.endsWith('.html'));
  for (const page of pages) {
    const file = path.join(dist, page);
    fs.writeFileSync(file, listLater(fs.readFileSync(file, 'utf8'), files));
  }
  console.log(`Listed ${files.join(' and ')} in ${pages.length} pages`);
}
