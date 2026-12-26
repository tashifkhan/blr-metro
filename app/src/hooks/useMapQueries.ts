import { mapService } from '../services/mapService';
import type { MapFamily } from '../types';
import { queryKeys } from './queryKeys';
import { useCachedQuery } from './useDmrcQueries';

export function useMapFamilyPrimaryQuery(family: MapFamily) {
  return useCachedQuery({
    queryKey: queryKeys.mapFamily(family),
    load: (shown) => mapService.getFamilyPrimaryMaps(family, shown),
    readCache: () => mapService.getCachedFamilyPrimaryMaps(family),
  });
}
