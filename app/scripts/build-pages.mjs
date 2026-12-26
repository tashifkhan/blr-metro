/**
 * Runs after `expo export`. The export is one HTML file for every URL, so
 * search engines saw the same empty page a hundred times. This writes a page
 * per station, line and main screen, each with its own head and the same facts
 * the app shows. The text is on screen until the app has loaded.
 *
 *   index.html          /
 *   map.html, ...       /map, /lines, /notifications, /about
 *   lines/PL.html       /lines/PL
 *   station/KGWA.html   /station/KGWA, and a copy for /station/kgwa
 *   app.html            screens that aren't worth indexing, and offline
 *   404.html            anything else
 *
 * `vercel.json` maps URLs to these files.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ABOUT, HOME, LINES, MAP, NOTICES, SITE_NAME, SITE_URL, lineHead, stationHead } from '../src/seo/titles.ts';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(APP, ...parts), 'utf8'));

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (value) => String(value).replace(/[&<>"]/g, (char) => ENTITIES[char]);
const list = (names) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Shown until the app mounts, which replaces everything inside #root. */
const STYLE = `
      .page { flex: 1; overflow: auto; box-sizing: border-box; padding: 32px 20px 48px; color: CanvasText;
        font: 16px/1.5 "Roboto Flex", system-ui, sans-serif; }
      .page > * { max-width: 640px; margin: 0 auto 16px; }
      .page h1 { font-size: 30px; line-height: 1.15; font-weight: 650; }
      .page h2 { font-size: 18px; margin-top: 28px; }
      .page a { color: inherit; text-underline-offset: 3px; }
      .page ol, .page ul { padding-left: 24px; }
      .page li { padding: 5px 0; }
      .page .line { border-left: 6px solid var(--line); padding-left: 12px; }
      .page small { opacity: 0.75; }
      /* The installed app opens straight into its own screens. */
      @media (display-mode: standalone) { .page { display: none; } }`;

const NOTE =
  '<p><small>An independent app, not run by BMRCL. Station data comes from BMRCL\'s public site.</small></p>';

const crumbs = (...items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, url], index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name,
    item: SITE_URL + url,
  })),
});

export function kannadaNames(rows) {
  const clean = (value) => String(value ?? '').replace(/[\r\n]/g, '').trim();
  return new Map(rows.map((row) => [clean(row.vStationCode).toUpperCase(), clean(row.vStationNameK)]));
}

/** Every indexable page: its head, visible content and structured data. */
export function describePages(network, kannada = new Map()) {
  const stations = new Map(network.stations.map((station) => [station.code, station]));
  const lines = new Map(network.lines.map((line) => [line.code, line]));
  const stationLink = (code) => `<a href="/station/${code}">${esc(stations.get(code).name)}</a>`;
  const lineLink = (line) => `<a href="/lines/${line.code}">${esc(line.name)}</a>`;
  const ends = (line) => [line.stations[0], line.stations.at(-1)];
  const lineItems = network.lines
    .map((line) => {
      const [first, last] = ends(line).map((code) => esc(stations.get(code).name));
      return `<li class="line" style="--line:${line.color}">${lineLink(line)}: ${first} to ${last}, ${line.stations.length} stations</li>`;
    })
    .join('\n');
  const lineList = `<ul style="list-style:none;padding:0">\n${lineItems}\n</ul>`;
  const total = `${stations.size} stations on ${lines.size} lines`;

  const pages = [
    {
      ...HOME,
      file: 'index.html',
      description: `Plan a trip on Bengaluru's Namma Metro. Routes, token and smart card fares, line changes and a map of ${total}. Free, and saved trips work offline.`,
      body: `<h1>Namma Metro route planner</h1>
<p>Pick two stations to see the route, where to change, and the token and smart card fares. It covers ${total} in Bengaluru.</p>
<h2>Lines</h2>
${lineList}
<p><a href="/map">Network map</a>, <a href="/lines">all stations</a>, <a href="/notifications">service notices</a>, <a href="/about">about the app</a></p>`,
      jsonLd: [
        { '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` },
        {
          '@type': 'WebApplication',
          name: SITE_NAME,
          url: `${SITE_URL}/`,
          applicationCategory: 'TravelApplication',
          operatingSystem: 'Web, Android',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
        },
      ],
    },
    {
      ...MAP,
      file: 'map.html',
      description: `Zoomable map of Bengaluru's Namma Metro: ${list(network.lines.map((line) => line.name))}, with every station and interchange.`,
      body: `<h1>Namma Metro map</h1>\n<p>${total} in Bengaluru.</p>\n${lineList}`,
      jsonLd: [crumbs(['Home', '/'], ['Map', MAP.path])],
    },
    {
      ...LINES,
      file: 'lines.html',
      description: `All ${total} of Bengaluru's Namma Metro, listed line by line with interchanges.`,
      body: `<h1>Namma Metro lines and stations</h1>\n${network.lines
        .map(
          (line) =>
            `<h2 class="line" style="--line:${line.color}">${lineLink(line)}</h2>\n<p>${line.stations.map(stationLink).join(', ')}</p>`,
        )
        .join('\n')}`,
      jsonLd: [crumbs(['Home', '/'], ['Lines', LINES.path])],
    },
    {
      ...NOTICES,
      file: 'notifications.html',
      description: "Current notices from BMRCL about Namma Metro services, timings and station closures in Bengaluru.",
      body: '<h1>Service notices</h1>\n<p>The latest notices BMRCL has published for Namma Metro. They load when the app opens.</p>',
      jsonLd: [crumbs(['Home', '/'], ['Notices', NOTICES.path])],
    },
    {
      ...ABOUT,
      file: 'about.html',
      description: 'A free, independent journey planner for Bengaluru\'s Namma Metro, on the web and Android, with an open API.',
      body: `<h1>About the Namma Metro app</h1>
<p>A free journey planner for Bengaluru's metro, on the web and Android. Station lists, fares and notices come from BMRCL's public site. Routes are worked out from the order of stations on each line.</p>
<p><a href="/api">API documentation</a>, <a href="https://github.com/tashifkhan/blr-metro">source code</a></p>`,
      jsonLd: [crumbs(['Home', '/'], ['About', ABOUT.path])],
    },
  ];

  for (const line of network.lines) {
    const [first, last] = ends(line).map((code) => stations.get(code).name);
    const changes = line.stations.map((code) => stations.get(code)).filter((station) => station.lines.length > 1);
    const changeText = changes.length
      ? `Change at ${list(
          changes.map(
            (station) =>
              `${station.name} for the ${list(station.lines.filter((code) => code !== line.code).map((code) => lines.get(code).name))}`,
          ),
        )}.`
      : '';
    pages.push({
      ...lineHead(line.code, line.name),
      file: `lines/${line.code}.html`,
      description: `${line.name} of Bengaluru's Namma Metro: ${line.stations.length} stations from ${first} to ${last}, in order. ${changeText}`.trim(),
      body: `<h1 class="line" style="--line:${line.color}">${esc(line.name)}</h1>
<p>${line.stations.length} stations from ${esc(first)} to ${esc(last)}. ${esc(changeText)}</p>
<ol>
${line.stations.map((code) => `<li>${stationLink(code)}</li>`).join('\n')}
</ol>
<p><a href="/lines">All lines</a></p>`,
      jsonLd: [
        crumbs(['Home', '/'], ['Lines', LINES.path], [line.name, `/lines/${line.code}`]),
        {
          '@type': 'ItemList',
          name: `${line.name} stations`,
          numberOfItems: line.stations.length,
          itemListElement: line.stations.map((code, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: stations.get(code).name,
            url: `${SITE_URL}/station/${code}`,
          })),
        },
      ],
    });
  }

  for (const station of network.stations) {
    const on = station.lines.map((code) => lines.get(code));
    const kn = kannada.get(station.code);
    const places = on.map((line) => {
      const at = line.stations.indexOf(station.code);
      const neighbours = [line.stations[at - 1], line.stations[at + 1]].filter(Boolean);
      const where = neighbours.length === 2 ? 'between' : 'next to';
      return { line, at, neighbours, where };
    });
    const sentence = ({ line, at, neighbours, where }, name) =>
      `Station ${at + 1} of ${line.stations.length} on the ${line.name}, ${where} ${neighbours.map(name).join(' and ')}.`;
    const change = on.length > 1 ? `Change here between the ${list(on.map((line) => line.name))}.` : '';
    const plain = places.map((place) => sentence(place, (code) => stations.get(code).name)).join(' ');
    const head = stationHead(station.code, station.name);
    pages.push({
      ...head,
      file: `station/${station.code}.html`,
      description: `${station.name}, Bengaluru. ${plain} ${change} Routes and fares from here.`.replace(/\s+/g, ' '),
      body: `<h1>${esc(head.title.replace(` | ${SITE_NAME}`, ''))}</h1>
${kn ? `<p lang="kn">${esc(kn)}</p>` : ''}
${places
  .map((place) => `<p class="line" style="--line:${place.line.color}">${sentence(place, stationLink).replace(place.line.name, lineLink(place.line))}</p>`)
  .join('\n')}
${change ? `<p>${esc(change)}</p>` : ''}
<p><a href="/">Plan a trip</a>, <a href="/map">see the map</a></p>`,
      jsonLd: [
        {
          '@type': 'SubwayStation',
          name: station.name,
          ...(kn ? { alternateName: kn } : {}),
          url: SITE_URL + head.path,
          address: { '@type': 'PostalAddress', addressLocality: 'Bengaluru', addressCountry: 'IN' },
          ...(station.lat && station.lng
            ? { geo: { '@type': 'GeoCoordinates', latitude: station.lat, longitude: station.lng } }
            : {}),
        },
        crumbs(['Home', '/'], [on[0].name, `/lines/${on[0].code}`], [station.name, head.path]),
      ],
    });
  }
  return pages;
}

/** Fill the exported HTML with one page's head and content. */
export function renderPage(template, page) {
  const url = page.path === null ? null : SITE_URL + page.path;
  const head = [
    `<title>${esc(page.title)}</title>`,
    page.description && `<meta name="description" content="${esc(page.description)}" />`,
    url ? `<link rel="canonical" href="${url}" />` : '<meta name="robots" content="noindex" />',
    `<meta property="og:title" content="${esc(page.title)}" />`,
    page.description && `<meta property="og:description" content="${esc(page.description)}" />`,
    url && `<meta property="og:url" content="${url}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:image" content="${SITE_URL}/og-image.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    page.jsonLd &&
      `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': page.jsonLd }).replace(/</g, '\\u003c')}</script>`,
    page.body && `<style>${STYLE}\n    </style>`,
  ].filter(Boolean);

  const cleaned = template
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/g, '');
  const withHead = cleaned.replace('</head>', () => `  ${head.join('\n    ')}\n  </head>`);
  if (!page.body) return withHead;
  const root = '<div id="root"></div>';
  if (!withHead.includes(root)) throw new Error('The export has no empty #root to fill.');
  return withHead.replace(root, () => `<div id="root"><main class="page">\n${page.body}\n${NOTE}\n</main></div>`);
}

export function sitemap(pages) {
  const urls = [...pages.map((page) => page.path), '/api'].map((url) => `  <url><loc>${SITE_URL}${url}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** File name to contents for everything this script adds to the export. */
export function buildFiles(template, network, rows) {
  const pages = describePages(network, kannadaNames(rows));
  const files = new Map(pages.map((page) => [page.file, renderPage(template, page)]));
  // The API takes codes in either case, so links in lower case are out there.
  // Vercel's paths are case-sensitive. The copy names the upper-case address.
  for (const [file, html] of [...files]) {
    if (/^(lines|station)\//.test(file)) files.set(file.toLowerCase(), html);
  }
  files.set('app.html', renderPage(template, { title: SITE_NAME, path: null }));
  files.set('404.html', renderPage(template, { title: `Page not found | ${SITE_NAME}`, path: null }));
  files.set('sitemap.xml', sitemap(pages));
  return files;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.join(APP, 'dist');
  const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const files = buildFiles(
    template,
    readJson('src/data/networkMap.json'),
    readJson('../api/data/stations.snapshot.json').results,
  );
  for (const [name, contents] of files) {
    fs.mkdirSync(path.dirname(path.join(dist, name)), { recursive: true });
    fs.writeFileSync(path.join(dist, name), contents);
  }
  console.log(`Wrote ${files.size} files to dist.`);
}
