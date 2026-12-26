import {
  hashKey,
  matchQuery,
  useQuery,
  useQueryClient,
  type QueryFunctionContext,
} from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { useDI } from '../di/DIContext';
import { catalogStaleTime, type Cached } from '../storage/catalogCache';
import type { RouteStrategy, StationSearchResult } from '../types';
import { queryKeys } from './queryKeys';

const NON_ALPHANUMERIC_REGEX = /[^A-Z0-9]/g;

/**
 * A query result with some fields replaced.
 *
 * React Query notes which fields a screen reads and renders it again only when
 * one of those changes. Spreading the result reads all of them, so screens
 * rendered each time any fetch started or finished. Inheriting from the result
 * leaves each read to the screen.
 */
function withFields<Q extends object, F extends object>(query: Q, fields: F): Omit<Q, keyof F> & F {
  return Object.create(query, Object.getOwnPropertyDescriptors(fields));
}

/**
 * Run a catalog query and hand screens the payload, not the cache envelope.
 *
 * `isOfflineCopy` is true when the network failed and the payload is an
 * earlier answer, from storage or still in memory. Screens use it to say the
 * copy may be old.
 */
export function useCachedQuery<T>(
  options: Omit<Parameters<typeof useQuery<Cached<T>>>[0], 'queryFn'> & {
    /** Read the copy already on disk so the screen paints before the network answers. */
    readCache: () => Promise<Cached<T> | null>;
    /** Loads the catalog. Receives the copy already on screen, if there is one. */
    load: (shown: Cached<T> | undefined) => Promise<Cached<T>>;
  },
) {
  const { readCache, load, queryKey, ...queryOptions } = options;
  const client = useQueryClient();
  const key = hashKey(queryKey);

  // The disk read is async, and `initialData` is only consulted when a query
  // is first created, which is before this read resolves. Set the data once
  // it arrives, but never over a response that landed in the meantime.
  useEffect(() => {
    if (client.getQueryData(queryKey) !== undefined) return;
    let cancelled = false;
    void readCache().then((stored) => {
      if (cancelled || !stored) return;
      if (client.getQueryData(queryKey) !== undefined) return;
      client.setQueryData<Cached<T>>(queryKey, stored, { updatedAt: stored.savedAt });
    });
    return () => {
      cancelled = true;
    };
    // `readCache` closes over the arguments of this render, and the effect
    // re-runs exactly when those arguments change the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key]);

  const query = useQuery<Cached<T>>({
    ...queryOptions,
    queryKey,
    queryFn: (context: QueryFunctionContext) =>
      load(context.client.getQueryData<Cached<T>>(context.queryKey)),
    staleTime: catalogStaleTime,
  });

  return withFields(query, {
    data: query.data?.data,
    isOfflineCopy: query.data?.fromCache === true,
  });
}

function normalizeForFuzzyMatch(value: string): string {
  return value.toUpperCase().replace(NON_ALPHANUMERIC_REGEX, '');
}

function levenshteinDistanceWithinLimit(
  source: string,
  target: string,
  maxDistance: number,
): number | null {
  if (Math.abs(source.length - target.length) > maxDistance) {
    return null;
  }

  const previous = Array.from({ length: target.length + 1 }, (_, index) => index);
  const current = new Array<number>(target.length + 1).fill(0);

  for (let row = 1; row <= source.length; row += 1) {
    current[0] = row;
    let rowMinimum = current[0];

    for (let col = 1; col <= target.length; col += 1) {
      const substitutionCost = source[row - 1] === target[col - 1] ? 0 : 1;
      const insertion = current[col - 1] + 1;
      const deletion = previous[col] + 1;
      const substitution = previous[col - 1] + substitutionCost;

      const value = Math.min(insertion, deletion, substitution);
      current[col] = value;
      rowMinimum = Math.min(rowMinimum, value);
    }

    if (rowMinimum > maxDistance) {
      return null;
    }

    for (let col = 0; col <= target.length; col += 1) {
      previous[col] = current[col];
    }
  }

  return previous[target.length] <= maxDistance ? previous[target.length] : null;
}

function computeSubsequenceScore(query: string, target: string): number | null {
  let searchStart = 0;
  let firstMatchIndex = -1;
  let previousMatchIndex = -1;
  let totalGaps = 0;
  let currentRun = 0;
  let bestRun = 0;

  for (const character of query) {
    const matchIndex = target.indexOf(character, searchStart);
    if (matchIndex < 0) {
      return null;
    }

    if (firstMatchIndex < 0) {
      firstMatchIndex = matchIndex;
    }

    if (previousMatchIndex >= 0) {
      const gap = matchIndex - previousMatchIndex - 1;
      totalGaps += gap;
      currentRun = gap === 0 ? currentRun + 1 : 0;
      bestRun = Math.max(bestRun, currentRun);
    }

    previousMatchIndex = matchIndex;
    searchStart = matchIndex + 1;
  }

  const score = 72 - firstMatchIndex * 0.35 - totalGaps * 0.5 + bestRun * 2;
  return score >= 45 ? score : null;
}

function computeTypoScore(query: string, tokens: readonly string[]): number | null {
  if (query.length < 4) {
    return null;
  }

  const maxDistance = Math.max(1, Math.floor(query.length / 4));

  let bestDistance: number | null = null;

  for (const token of tokens) {
    const distance = levenshteinDistanceWithinLimit(query, token, maxDistance);
    if (distance === null) {
      continue;
    }

    if (bestDistance === null || distance < bestDistance) {
      bestDistance = distance;
      if (bestDistance === 0) {
        break;
      }
    }
  }

  if (bestDistance === null) {
    return null;
  }

  return 58 - bestDistance * 12;
}

/**
 * Score one prepared field against an already-uppercased query.
 *
 * The name, its normalized form and its tokens are computed once per catalog
 * (`indexStations`), so a keystroke only does the comparisons.
 */
function scorePrepared(
  query: string,
  candidate: string,
  normalizedCandidate: string,
  tokens: readonly string[],
): number | null {
  if (candidate === query) {
    return 140;
  }

  if (candidate.startsWith(query)) {
    return 120 - Math.min(20, candidate.length - query.length);
  }

  const includesIndex = candidate.indexOf(query);
  if (includesIndex >= 0) {
    return 95 - Math.min(30, includesIndex);
  }

  const normalizedQuery = normalizeForFuzzyMatch(query);

  if (!normalizedCandidate || !normalizedQuery) {
    return null;
  }

  if (normalizedCandidate === normalizedQuery) {
    return 130;
  }

  if (normalizedCandidate.startsWith(normalizedQuery)) {
    return 112;
  }

  const normalizedIncludesIndex = normalizedCandidate.indexOf(normalizedQuery);
  if (normalizedIncludesIndex >= 0) {
    return 88 - Math.min(28, normalizedIncludesIndex);
  }

  const subsequenceScore = computeSubsequenceScore(normalizedQuery, normalizedCandidate);
  if (subsequenceScore !== null) {
    return subsequenceScore;
  }

  return computeTypoScore(normalizedQuery, tokens);
}

interface IndexedStation {
  station: StationSearchResult;
  name: string;
  code: string;
  nameNormalized: string;
  codeNormalized: string;
  tokens: string[];
}

/**
 * Uppercasing and splitting a name is most of the cost of a keystroke, and
 * the catalog does not change while someone is typing. Done once per catalog,
 * and shared by every search field.
 */
const indexes = new WeakMap<StationSearchResult[], IndexedStation[]>();
const NO_STATIONS: StationSearchResult[] = [];

function indexStations(stations: StationSearchResult[]): IndexedStation[] {
  const existing = indexes.get(stations);
  if (existing) return existing;
  const index = stations.map((station) => {
    const name = station.station_name.toUpperCase();
    const code = station.station_code.toUpperCase();
    return {
      station,
      name,
      code,
      nameNormalized: normalizeForFuzzyMatch(name),
      codeNormalized: normalizeForFuzzyMatch(code),
      tokens: name
        .split(/[^A-Z0-9]+/)
        .map((token) => normalizeForFuzzyMatch(token))
        .filter((token) => token.length > 0),
    };
  });
  indexes.set(stations, index);
  return index;
}

function scoreIndexed(entry: IndexedStation, query: string): number | null {
  const nameScore = scorePrepared(query, entry.name, entry.nameNormalized, entry.tokens);
  const codeScore = scorePrepared(query, entry.code, entry.codeNormalized, entry.tokens);

  if (nameScore === null && codeScore === null) {
    return null;
  }

  return Math.max(nameScore ?? Number.NEGATIVE_INFINITY, codeScore ?? Number.NEGATIVE_INFINITY);
}

function filterStations(index: IndexedStation[], query: string): StationSearchResult[] {
  const normalizedQuery = query.toUpperCase();

  return index
    .map((entry) => ({
      station: entry.station,
      score: scoreIndexed(entry, normalizedQuery),
    }))
    .filter((entry): entry is { station: StationSearchResult; score: number } => entry.score !== null)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      return left.station.station_name.localeCompare(right.station.station_name);
    })
    .map((entry) => entry.station);
}

/** Every station, painted from storage first. */
export function useStationsQuery() {
  const { dmrcService } = useDI();

  const cachedStationsQuery = useQuery({
    queryKey: queryKeys.stationsCache(),
    queryFn: () => dmrcService.getCachedStations(),
    staleTime: Infinity,
  });

  return useQuery({
    queryKey: queryKeys.stations(),
    queryFn: () => dmrcService.getStations(),
    enabled: !cachedStationsQuery.isPending,
    initialData: () => cachedStationsQuery.data ?? undefined,
    // The stored copy counts as stale from the start, so a launch still
    // checks for a newer list.
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
  });
}

export function useMetroLinesQuery() {
  const { dmrcService } = useDI();
  return useCachedQuery({
    queryKey: queryKeys.lines(),
    load: (shown) => dmrcService.getLines(shown),
    readCache: () => dmrcService.getCachedLines(),
  });
}

export function useNotificationsQuery() {
  const { dmrcService } = useDI();
  return useCachedQuery({
    queryKey: queryKeys.notifications(),
    load: (shown) => dmrcService.getNotifications(shown),
    readCache: () => dmrcService.getCachedNotifications(),
  });
}

export function useStationSearchQuery(query: string) {
  const normalizedQuery = query.trim();
  const { data: stations = NO_STATIONS, isLoading, isError, refetch } = useStationsQuery();

  const data = useMemo(
    () => (normalizedQuery ? filterStations(indexStations(stations), normalizedQuery) : stations),
    [stations, normalizedQuery],
  );

  /** `failed` means there is no list to search, which is not the same as no match. */
  return { data, isLoading, failed: isError && stations.length === 0, refetch };
}

export function useJourneyPlanCachedQuery(
  fromStationCode: string,
  toStationCode: string,
  strategy: RouteStrategy,
) {
  const { dmrcService } = useDI();
  const query = useQuery({
    queryKey: queryKeys.journeyPlan(fromStationCode, toStationCode, strategy),
    queryFn: (context) =>
      dmrcService.planJourneyWithLocalCache(
        { fromStationCode, toStationCode, strategy },
        context.client.getQueryData(context.queryKey),
        // Keep the Frequent list on Plan up to date.
        () => void context.client.invalidateQueries({ queryKey: queryKeys.popularRoutesAll() }),
      ),
    enabled: fromStationCode.length > 1 && toStationCode.length > 1,
    // A stored plan is shown because the network failed, so it stays stale
    // and refetches as soon as a connection is back. A live plan keeps the
    // short window it had before.
    staleTime: (query) => (query.state.data?.fromCache ? 0 : 2 * 60_000),
    // Keep the last strategy's plan on screen while the other strategy loads.
    // Another trip's plan would put its fare under this trip's stations.
    placeholderData: (previous, previousQuery) =>
      previousQuery &&
      matchQuery({ queryKey: queryKeys.journeyPlans(fromStationCode, toStationCode) }, previousQuery)
        ? previous
        : undefined,
  });

  return withFields(query, {
    data: query.data?.data,
    /** Set when this is an earlier plan, because planning it again failed. */
    savedAt: query.data?.fromCache ? query.data.savedAt : null,
  });
}

export function usePopularRoutesQuery(limit = 5) {
  const { dmrcService } = useDI();
  return useQuery({
    queryKey: queryKeys.popularRoutes(limit),
    queryFn: () => dmrcService.getPopularRoutes(limit),
  });
}

export function useStationsByLineQuery(lineCode: string) {
  const { dmrcService } = useDI();
  return useCachedQuery({
    queryKey: queryKeys.stationsByLine(lineCode),
    load: (shown) => dmrcService.getStationsByLine(lineCode, shown),
    enabled: lineCode.trim().length > 0,
    readCache: () => dmrcService.getCachedStationsByLine(lineCode),
  });
}

export function useStationDetailQuery(stationCode: string) {
  const { dmrcService } = useDI();
  return useCachedQuery({
    queryKey: queryKeys.stationDetail(stationCode),
    load: (shown) => dmrcService.getStationDetail(stationCode, shown),
    enabled: stationCode.trim().length > 0,
    readCache: () => dmrcService.getCachedStationDetail(stationCode),
  });
}
