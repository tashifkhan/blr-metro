/**
 * Page titles and canonical paths, shared by the static pages that
 * `scripts/build-pages.mjs` writes and the title the app sets once it runs.
 * Search engines read both, so they have to agree.
 */

export const SITE_URL = 'https://blr-metro.tashif.codes';
export const SITE_NAME = 'Namma Metro';

type Head = {
  title: string;
  /** The page's one address. Null for screens that shouldn't be in search. */
  path: string | null;
};

export const HOME: Head = { title: 'Namma Metro route planner, fares and map', path: '/' };
export const MAP: Head = { title: 'Namma Metro map with every line and station', path: '/map' };
export const LINES: Head = { title: 'Namma Metro lines and stations', path: '/lines' };
export const NOTICES: Head = { title: 'Namma Metro service notices', path: '/notifications' };
export const ABOUT: Head = { title: 'About the Namma Metro app', path: '/about' };

export function stationHead(code: string, name: string): Head {
  const label = /station/i.test(name) ? name : `${name} metro station`;
  return { title: `${label} | ${SITE_NAME}`, path: `/station/${code}` };
}

export function lineHead(code: string, name: string): Head {
  return { title: `${name} stations in order | ${SITE_NAME}`, path: `/lines/${code}` };
}

type Params = Record<string, unknown> | undefined;
type Named = { code: string; name: string };

/**
 * The screen each tab opens on. The first time a tab is opened, navigation
 * reports the tab itself, because the stack inside it hasn't mounted yet.
 */
const TAB_SCREENS: Record<string, string> = {
  HomeTab: 'Home',
  MapTab: 'MetroMap',
  NetworkTab: 'Network',
  SavedTab: 'Saved',
  AlertsTab: 'Notifications',
};

/** The head for a screen, or for a deep link that arrived with only a code. */
export function headForRoute(
  route: string,
  params: Params,
  stations: readonly Named[],
  lines: readonly Named[],
): Head {
  const first = TAB_SCREENS[route];
  if (first) {
    // `navigate('HomeTab', { screen, params })` names the screen it wants.
    const target = params as { screen?: string; params?: Params } | undefined;
    return headForRoute(target?.screen ?? first, target?.params, stations, lines);
  }

  const text = (key: string) => (typeof params?.[key] === 'string' ? (params[key] as string) : '');
  const nameOf = (list: readonly Named[], code: string) => list.find((item) => item.code === code)?.name;

  switch (route) {
    case 'Home':
      return HOME;
    case 'MetroMap':
      return MAP;
    case 'Network':
      return LINES;
    case 'Notifications':
      return NOTICES;
    case 'About':
      return ABOUT;
    case 'StationDetail': {
      const code = text('stationCode');
      return stationHead(code, nameOf(stations, code) ?? (text('stationName') || code));
    }
    case 'LineStations': {
      const code = text('lineCode');
      return lineHead(code, nameOf(lines, code) ?? (text('lineName') || code));
    }
    case 'JourneyResults': {
      const from = nameOf(stations, text('fromCode')) ?? text('fromName');
      const to = nameOf(stations, text('toCode')) ?? text('toName');
      return { title: from && to ? `${from} to ${to} by metro | ${SITE_NAME}` : SITE_NAME, path: null };
    }
    default:
      return { title: `${route} | ${SITE_NAME}`, path: null };
  }
}
