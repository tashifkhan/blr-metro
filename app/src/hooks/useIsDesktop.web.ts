import { useSyncExternalStore } from 'react';

/** Viewport width at or above which the web build uses the desktop shell. */
const query = window.matchMedia('(min-width: 960px)');

function subscribe(onChange: () => void): () => void {
  // Safari only grew `addEventListener` on a media query list in 14.
  if (typeof query.addEventListener !== 'function') return () => {};
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/**
 * True at desktop widths. Narrow viewports keep the tab bar, so phones get the
 * same layout as the app. Components re-render when the window crosses the
 * breakpoint, not on every resize, such as a phone's keyboard opening.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => query.matches);
}
