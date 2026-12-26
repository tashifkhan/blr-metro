import type { LinkingOptions } from '@react-navigation/native';

import type { RootTabParamList } from './types';

/** The API takes codes in either case, so links in lower case are out there. */
const upper = (code: string) => code.toUpperCase();
const station = { stationCode: upper };
const line = { lineCode: upper };
const journey = { fromCode: upper, toCode: upper };

/**
 * Client-side routes for the web build. Tab switches, pushed pages, and the
 * search query all land in the URL, so pages are shareable and the browser
 * back button works. Native ignores the https prefixes and behaves as before.
 *
 * Detail paths stay unique per tab (`/station/...` under Plan,
 * `/lines/station/...` under Network) so an incoming URL resolves to exactly
 * one stack. Everything not in the path segments (station names, codes left
 * over, departure time) rides along as query params automatically.
 */
export const navigationLinking: LinkingOptions<RootTabParamList> = {
  prefixes: [
    'https://blr-metro.tashif.codes',
    'https://blr-metro.vercel.app',
    'http://localhost:8081',
    'http://localhost:19006',
  ],
  config: {
    screens: {
      HomeTab: {
        path: '',
        screens: {
          Home: '',
          JourneyResults: { path: 'journey/:fromCode/:toCode', parse: journey },
          StationDetail: { path: 'station/:stationCode', parse: station },
          Settings: 'settings',
          Appearance: { path: 'settings/appearance', alias: ['appearance'] },
          About: 'about',
        },
      },
      MapTab: {
        path: 'map',
        screens: {
          MetroMap: '',
          StationDetail: { path: 'station/:stationCode', parse: station },
        },
      },
      NetworkTab: {
        path: 'lines',
        initialRouteName: 'Network',
        screens: {
          Network: { path: '', alias: [{ path: 'search', exact: true }] },
          LineStations: { path: ':lineCode', parse: line },
          StationDetail: {
            path: 'station/:stationCode',
            alias: [{ path: 'search/station/:stationCode', exact: true, parse: station }],
            parse: station,
          },
        },
      },
      SavedTab: {
        path: 'saved',
        initialRouteName: 'Saved',
        screens: {
          Saved: '',
          JourneyResults: { path: 'journey/:fromCode/:toCode', parse: journey },
          StationDetail: { path: 'station/:stationCode', parse: station },
        },
      },
      AlertsTab: {
        path: 'notifications',
        screens: {
          Notifications: '',
        },
      },
    },
  },
};
