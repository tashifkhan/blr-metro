import type { Query } from '@tanstack/react-query';

import { offlineStore } from './offlineStore';
import type {
  MapAssetByFormatResponse,
  MetroLine,
  PassengerNotification,
  StationByLineItem,
  StationDetail,
} from '../types';

/**
 * The catalogs a rider can keep using once the train enters a tunnel.
 *
 * A successful response replaces the stored copy. A failed request returns the
 * stored copy instead of failing the screen. Nothing here expires: an old line
 * list is more useful underground than an error, and the screens say when a
 * copy is the stored one.
 */
export interface Cached<T> {
  data: T;
  /** When the network gave this answer. */
  savedAt: number;
  /** True when the network failed and this is an earlier answer. */
  fromCache: boolean;
}

/**
 * A stored copy is shown immediately and stays stale, so the next focus or
 * reconnect refetches it. A live response keeps the normal five-minute window.
 */
export function catalogStaleTime<T>(query: Query<Cached<T>, Error, Cached<T>>): number {
  return query.state.data?.fromCache ? 0 : 5 * 60_000;
}

/**
 * What to show after a refresh failed: the newer of the answer on screen and
 * the one in storage, marked as a saved copy from when it was fetched. The one
 * on screen can be newer when its copy couldn't be written.
 */
export function savedCopy<T>(
  shown: Cached<T> | undefined,
  stored: { data: T; savedAt: number } | null,
): Cached<T> | null {
  const newest = shown && (!stored || shown.savedAt >= stored.savedAt) ? shown : stored;
  return newest && { data: newest.data, savedAt: newest.savedAt, fromCache: true };
}

async function readThrough<T>(
  key: string,
  load: () => Promise<T>,
  shown?: Cached<T>,
): Promise<Cached<T>> {
  try {
    const data = await load();
    const savedAt = Date.now();
    // Show the answer now. A slow or failed write must not hold it up.
    offlineStore.put(key, data, savedAt).catch(() => undefined);
    return { data, savedAt, fromCache: false };
  } catch (error) {
    const stored = await offlineStore.get<T>(key).catch(() => null);
    const copy = savedCopy(shown, stored && { data: stored.payload, savedAt: stored.savedAt });
    if (copy) return copy;
    throw error;
  }
}

/**
 * Every key carries `dmrc`, the network id from the Delhi app this one was
 * forked from. It stays so copies stored by earlier versions still load.
 */
const NETWORK = 'dmrc';
const LINES = `lines:${NETWORK}`;
const NOTIFICATIONS = `notifications:${NETWORK}`;

function stationsByLineKey(lineCode: string): string {
  return `line-stations:${NETWORK}:${lineCode.trim().toUpperCase()}`;
}

function stationDetailKey(stationCode: string): string {
  return `station:${NETWORK}:${stationCode.trim().toUpperCase()}`;
}

function mapKey(family: string): string {
  return `map:${family}:${NETWORK}`;
}

export const catalogCache = {
  /** The copy already on disk, used to paint a screen before the network answers. */
  readLines: () => offlineStore.get<MetroLine[]>(LINES),

  readNotifications: () => offlineStore.get<PassengerNotification[]>(NOTIFICATIONS),

  readStationsByLine: (lineCode: string) =>
    offlineStore.get<StationByLineItem[]>(stationsByLineKey(lineCode)),

  readStationDetail: (stationCode: string) =>
    offlineStore.get<StationDetail>(stationDetailKey(stationCode)),

  readMap: (family: string) => offlineStore.get<MapAssetByFormatResponse>(mapKey(family)),

  lines: (load: () => Promise<MetroLine[]>, shown?: Cached<MetroLine[]>) =>
    readThrough(LINES, load, shown),

  notifications: (
    load: () => Promise<PassengerNotification[]>,
    shown?: Cached<PassengerNotification[]>,
  ) => readThrough(NOTIFICATIONS, load, shown),

  stationsByLine: (
    lineCode: string,
    load: () => Promise<StationByLineItem[]>,
    shown?: Cached<StationByLineItem[]>,
  ) => readThrough(stationsByLineKey(lineCode), load, shown),

  stationDetail: (
    stationCode: string,
    load: () => Promise<StationDetail>,
    shown?: Cached<StationDetail>,
  ) => readThrough(stationDetailKey(stationCode), load, shown),

  map: (
    family: string,
    load: () => Promise<MapAssetByFormatResponse>,
    shown?: Cached<MapAssetByFormatResponse>,
  ) => readThrough(mapKey(family), load, shown),
};
