import type { DocumentTitleOptions } from '@react-navigation/native';

import networkMap from '../data/networkMap.json';
import { SITE_URL, headForRoute } from './titles';

/**
 * Keeps the tab title and the canonical link on the open screen. Safari shares
 * the canonical address, so one left over from the first page would send
 * people to the wrong station.
 */
export const documentTitle: DocumentTitleOptions = {
  formatter: (_options, route) => {
    if (!route) return document.title;
    const head = headForRoute(
      route.name,
      route.params as Record<string, unknown> | undefined,
      networkMap.stations,
      networkMap.lines,
    );

    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (head.path === null) {
      link?.remove();
    } else {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'canonical';
        document.head.append(link);
      }
      link.href = SITE_URL + head.path;
    }
    return head.title;
  },
};
