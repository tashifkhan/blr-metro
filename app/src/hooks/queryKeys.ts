import type { MapFamily, RouteStrategy } from '../types';

export const queryKeys = {
  lines: () => ['lines'] as const,
  notifications: () => ['notifications'] as const,
  stations: () => ['stations'] as const,
  stationsCache: () => ['stations-cache'] as const,
  journeyPlan: (fromStationCode: string, toStationCode: string, strategy: RouteStrategy) =>
    ['journey-plan', fromStationCode, toStationCode, strategy] as const,
  /** Every strategy's plan between two stations. */
  journeyPlans: (fromStationCode: string, toStationCode: string) =>
    ['journey-plan', fromStationCode, toStationCode] as const,
  popularRoutesAll: () => ['popular-routes'] as const,
  popularRoutes: (limit: number) => ['popular-routes', limit] as const,
  mapFamily: (family: MapFamily) => ['map', family] as const,
  stationsByLine: (lineCode: string) => ['stations-by-line', lineCode] as const,
  stationDetail: (stationCode: string) => ['station-detail', stationCode] as const,
};
