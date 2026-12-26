import { useEffect, useState } from 'react';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';

/**
 * Web version of `deferred.tsx`: the four screens are a separate download.
 *
 * They share one chunk on purpose. Expo moves modules used by two chunks into
 * one the page loads up front, so a chunk per screen would put Reanimated and
 * the map back into the first load.
 */
type Screens = typeof import('./mapScreens');

let screens: Screens | null = null;
let loading: Promise<void> | null = null;

function load(): Promise<void> {
  loading ??= import('./mapScreens').then(
    (loaded) => {
      screens = loaded;
    },
    (error) => {
      // Let the next screen that needs it try again.
      loading = null;
      throw error;
    },
  );
  return loading;
}

function deferred(name: keyof Screens) {
  function DeferredScreen() {
    const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

    useEffect(() => {
      let active = true;
      load().then(
        () => active && setState('ready'),
        () => active && setState('failed'),
      );
      return () => {
        active = false;
      };
    }, []);

    if (screens) {
      const Screen = screens[name];
      return <Screen />;
    }
    if (state === 'failed') {
      // After a deploy the old file is gone, and only a fresh page knows the
      // new name.
      return <ErrorState message="Could not load this page" onRetry={() => window.location.reload()} />;
    }
    return <LoadingState />;
  }
  return () => DeferredScreen;
}

export const getJourneyResults = deferred('JourneyResultsScreen');
export const getMetroMap = deferred('MetroMapScreen');
export const getNotifications = deferred('NotificationsScreen');
export const getStationDetail = deferred('StationDetailScreen');

/**
 * Fetch the chunk once the first screen is up, so the other pages open
 * without waiting and still open after the connection drops.
 */
export function preloadDeferredScreens(): () => void {
  const run = () => void load().catch(() => undefined);
  // Safari has no requestIdleCallback.
  if (typeof requestIdleCallback === 'function') {
    const handle = requestIdleCallback(run, { timeout: 4_000 });
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(run, 1_500);
  return () => clearTimeout(timer);
}
