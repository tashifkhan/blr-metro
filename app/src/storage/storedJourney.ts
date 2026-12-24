import type { PlannedJourney } from '../types';

/**
 * A plan read back from storage, with the moment it was stored.
 *
 * `savedAt` is not part of the plan the API returns, so it lives beside the
 * payload.
 */
export interface StoredJourney {
  plan: PlannedJourney;
  savedAt: number;
}

/**
 * Key for one planned route. The `dmrc` prefix comes from the Delhi app this
 * one was forked from and stays, so plans stored by earlier versions still
 * match.
 */
export function journeyKey(fromCode: string, toCode: string, strategy: string): string {
  return `dmrc:${fromCode.trim().toUpperCase()}_${toCode.trim().toUpperCase()}_${strategy}`;
}

/** Whether stored JSON holds everything the results screen reads. */
export function isPlannedJourney(value: unknown): value is PlannedJourney {
  if (typeof value !== 'object' || value === null) return false;
  const plan = value as Partial<PlannedJourney>;
  return (
    typeof plan.strategy === 'string' &&
    typeof plan.station_count === 'number' &&
    typeof plan.origin?.code === 'string' &&
    typeof plan.destination?.code === 'string' &&
    Array.isArray(plan.legs) &&
    Array.isArray(plan.interchanges) &&
    typeof plan.fare?.bmrc?.token === 'number'
  );
}
