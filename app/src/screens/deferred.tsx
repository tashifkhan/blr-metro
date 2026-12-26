/**
 * The screens that need the map, Reanimated and the gesture handler, which is
 * most of the app's code. Nothing on Plan uses them, so they are left out of
 * startup: `getComponent` on a stack screen runs these when the screen opens.
 *
 * The web build has its own version of this file and downloads them later.
 */

export const getJourneyResults = () =>
  (require('./JourneyResultsScreen') as typeof import('./JourneyResultsScreen')).JourneyResultsScreen;

export const getMetroMap = () =>
  (require('./MetroMapScreen') as typeof import('./MetroMapScreen')).MetroMapScreen;

export const getNotifications = () =>
  (require('./NotificationsScreen') as typeof import('./NotificationsScreen')).NotificationsScreen;

export const getStationDetail = () =>
  (require('./StationDetailScreen') as typeof import('./StationDetailScreen')).StationDetailScreen;

/** Load them once the first screen is up, so opening one doesn't have to. */
export function preloadDeferredScreens(): () => void {
  const handle = requestIdleCallback(() => {
    getJourneyResults();
    getMetroMap();
    getNotifications();
    getStationDetail();
  });
  return () => cancelIdleCallback(handle);
}
