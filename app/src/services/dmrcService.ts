import type { ApiClient } from '../api/client';
import { asSavedCopy, catalogCache, type Cached } from '../storage/catalogCache';
import { popularRoutesRepository } from '../storage/popularRoutesRepository';
import { stationSearchCacheRepository } from '../storage/stationSearchCacheRepository';
import type {
  MetroLine,
  PassengerNotification,
  PlannedJourney,
  RouteStrategy,
  StationByLineItem,
  StationDetail,
  StationSearchResult,
} from '../types';
import { bmrcApi } from './bmrcApi';

export interface PlanJourneyRequest {
  fromStationCode: string;
  toStationCode: string;
  strategy: RouteStrategy;
}

/** A stored document, marked as an offline copy. `null` when nothing is stored. */
function asCached<T>(
  document: { payload: T; savedAt: number } | null,
): Cached<T> | null {
  if (!document) return null;
  return { data: document.payload, savedAt: document.savedAt, fromCache: true };
}

export class DmrcService {
  constructor(private readonly apiClient: ApiClient) {}

  getCachedLines(): Promise<Cached<MetroLine[]> | null> {
    return catalogCache.readLines().then(asCached);
  }

  getLines(shown?: Cached<MetroLine[]>): Promise<Cached<MetroLine[]>> {
    return catalogCache.lines(() => bmrcApi.getLines(this.apiClient), shown);
  }

  getCachedNotifications(): Promise<Cached<PassengerNotification[]> | null> {
    return catalogCache.readNotifications().then(asCached);
  }

  getNotifications(
    shown?: Cached<PassengerNotification[]>,
  ): Promise<Cached<PassengerNotification[]>> {
    return catalogCache.notifications(() => bmrcApi.getNews(this.apiClient), shown);
  }

  getCachedStations(): Promise<StationSearchResult[] | null> {
    return stationSearchCacheRepository.getStations();
  }

  async getStations(): Promise<StationSearchResult[]> {
    try {
      const stations = await bmrcApi.getStations(this.apiClient);
      stationSearchCacheRepository.saveStations(stations).catch(() => undefined);
      return stations;
    } catch (error) {
      const cached = await stationSearchCacheRepository.getStations();
      if (cached) return cached;
      throw error;
    }
  }

  /**
   * Plan a journey, keeping the last successful plan for this route so a
   * tunnel does not erase the answer already on screen.
   */
  async planJourneyWithLocalCache(
    { fromStationCode, toStationCode, strategy }: PlanJourneyRequest,
    shown: Cached<PlannedJourney> | undefined,
    onSaved: () => void,
  ): Promise<Cached<PlannedJourney>> {
    try {
      const plan = await bmrcApi.planJourney(
        this.apiClient,
        fromStationCode,
        toStationCode,
        strategy,
      );
      const savedAt = Date.now();
      popularRoutesRepository
        .savePlannedJourney(fromStationCode, toStationCode, strategy, plan)
        .then(onSaved)
        .catch(() => undefined);
      return { data: plan, savedAt, fromCache: false };
    } catch (error) {
      // Keep the plan already on screen rather than swapping in an older
      // stored one.
      if (shown && !shown.fromCache) return asSavedCopy(shown);

      const cached = await popularRoutesRepository.getPlannedJourney(
        fromStationCode,
        toStationCode,
        strategy,
      );
      if (cached) {
        return { data: cached.plan, savedAt: cached.savedAt, fromCache: true };
      }
      throw error;
    }
  }

  async getPopularRoutes(limit = 5) {
    return popularRoutesRepository.getPopularRoutes(limit);
  }

  getCachedStationsByLine(lineCode: string): Promise<Cached<StationByLineItem[]> | null> {
    return catalogCache.readStationsByLine(lineCode).then(asCached);
  }

  getStationsByLine(
    lineCode: string,
    shown?: Cached<StationByLineItem[]>,
  ): Promise<Cached<StationByLineItem[]>> {
    return catalogCache.stationsByLine(
      lineCode,
      () => bmrcApi.getLineStations(this.apiClient, lineCode),
      shown,
    );
  }

  getCachedStationDetail(stationCode: string): Promise<Cached<StationDetail> | null> {
    return catalogCache.readStationDetail(stationCode).then(asCached);
  }

  getStationDetail(
    stationCode: string,
    shown?: Cached<StationDetail>,
  ): Promise<Cached<StationDetail>> {
    return catalogCache.stationDetail(
      stationCode,
      () => bmrcApi.getStation(this.apiClient, stationCode),
      shown,
    );
  }
}
