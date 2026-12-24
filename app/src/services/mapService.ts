import { apiClient } from '../api/client';
import { catalogCache, type Cached } from '../storage/catalogCache';
import type { MapAsset, MapAssetByFormatResponse, MapFamily } from '../types';

const API_V1 = '/api/v1';

export const mapService = {
  /** The last metadata this device stored for one family, if any. */
  async getCachedFamilyPrimaryMaps(
    family: MapFamily,
  ): Promise<Cached<MapAssetByFormatResponse> | null> {
    const stored = await catalogCache.readMap(family);
    if (!stored) return null;
    return { data: stored.payload, savedAt: stored.savedAt, fromCache: true };
  },

  /**
   * The metadata is cached so the map opens from the image `expo-image`
   * already stored on disk, even when the metadata call fails.
   */
  getFamilyPrimaryMaps(
    family: MapFamily,
    shown?: Cached<MapAssetByFormatResponse>,
  ): Promise<Cached<MapAssetByFormatResponse>> {
    const load = async (): Promise<MapAssetByFormatResponse> => {
      const assets = await apiClient.get<MapAsset[]>(`${API_V1}/maps`);
      return { family, image: assets.find((asset) => asset.family === family) ?? null };
    };
    return catalogCache.map(family, load, shown);
  },

  /** The app's own proxy, so the image loads without hitting BMRCL directly. */
  getProxyFileUrl(family: MapFamily): string {
    return `${apiClient.baseUrl}${API_V1}/maps/${family}/file`;
  },
};
