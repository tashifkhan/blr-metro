/**
 * Where a station really is.
 *
 * BMRCL's feed carries typo'd coordinates (Seetharam Palya as 12.098, 77.071,
 * a field near Mandya). The API repairs them now, but a station detail saved
 * before that, or an API not yet redeployed, can still hold the bad pair. The
 * bundled network map is built from repaired data, so it wins whenever the
 * feed's pair falls outside Bengaluru.
 */

import raw from '../data/networkMap.json';

const LAT = [12.75, 13.15] as const;
const LNG = [77.35, 77.85] as const;

const BUNDLED = new Map(
  (raw as { stations: { code: string; lat: number; lng: number }[] }).stations.map((s) => [
    s.code.toUpperCase(),
    { latitude: s.lat, longitude: s.lng },
  ]),
);

function inBengaluru(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return lat != null && lng != null && lat > LAT[0] && lat < LAT[1] && lng > LNG[0] && lng < LNG[1];
}

export function stationCoords(
  code: string,
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): { latitude: number; longitude: number } | null {
  if (inBengaluru(latitude, longitude)) return { latitude: latitude!, longitude: longitude! };
  return BUNDLED.get(code.trim().toUpperCase()) ?? null;
}
