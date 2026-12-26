import { readJson, writeJson } from './webStore';
import type { StationSearchResult } from '../types';

// Unchanged since the Delhi fork, so the list stored by earlier versions loads.
const CACHE_KEY = 'dmrc:stations-all-v2-dmrc';

export const stationSearchCacheRepository = {
  async saveStations(stations: StationSearchResult[]): Promise<void> {
    writeJson(CACHE_KEY, stations);
  },

  async getStations(): Promise<StationSearchResult[] | null> {
    return readJson<StationSearchResult[]>(CACHE_KEY);
  },
};
