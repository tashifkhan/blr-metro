import type { ApiClient } from '../api/client';
import type {
  MetroLine,
  PassengerNotification,
  PlannedJourney,
  PlannedLeg,
  PlannedStop,
  RouteStrategy,
  StationByLineItem,
  StationDetail,
  StationSearchResult,
} from '../types';

const API_V1 = '/api/v1';

interface BmrcStationLine {
  line_code: string;
  line_id: number;
  line_name: string;
  line_name_kn: string;
  color: string;
  color_hex: string | null;
  order: number;
}

interface BmrcStation {
  code: string;
  name: string;
  name_kn: string;
  latitude: number | null;
  longitude: number | null;
  interchange: boolean;
  lines: BmrcStationLine[];
}

interface BmrcLine {
  code: string;
  line_id: number;
  name: string;
  name_kn: string;
  color: string;
  color_hex: string | null;
  station_count: number;
  start_station: string | null;
  end_station: string | null;
}

interface BmrcLineDetail extends BmrcLine {
  stations: BmrcStation[];
}

interface BmrcLeg {
  line_code: string;
  line_name: string;
  line_name_kn: string;
  color: string;
  color_hex: string | null;
  from_station: { code: string; name: string; name_kn: string };
  to_station: { code: string; name: string; name_kn: string };
  stations: { code: string; name: string; name_kn: string }[];
  hop_count: number;
}

interface BmrcPlan {
  from_station: { code: string; name: string; name_kn: string };
  to_station: { code: string; name: string; name_kn: string };
  strategy: RouteStrategy;
  strategies_differ: boolean;
  station_count: number;
  legs: BmrcLeg[];
  interchanges: { code: string; name: string; name_kn: string }[];
  fare: {
    zone: string;
    token: number;
    smart_card_peak: number;
    smart_card_off_peak: number;
    group_ticket: number;
    source: string;
  };
  parking_at_origin: {
    station_code: string;
    station_name: string;
    two_wheeler: number | null;
    four_wheeler: number | null;
    lcv: number | null;
  } | null;
}

interface BmrcNewsItem {
  id: number;
  title: string;
  title_kn: string;
  from_date: string | null;
  to_date: string | null;
  marquee: boolean;
  latest: boolean;
  pdf_url: string | null;
  pdf_url_kn: string | null;
}

/** BMRC sends an ISO timestamp; the notices read as a date, not a time. */
function newsDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Station codes are the stable key everywhere else, so they also stand in for
 * the numeric ids the view layer expects. A small deterministic hash keeps
 * list keys stable across fetches without inventing a second identity.
 */
function idForCode(code: string): number {
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) {
    hash = (hash * 31 + code.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function lineFromBmrc(line: BmrcLine): MetroLine {
  return {
    id: line.line_id,
    name: line.name,
    name_kn: line.name_kn,
    line_color: line.name,
    line_code: line.code,
    primary_color_code: line.color_hex ?? '#6D28D9',
    start_station: line.start_station ?? '',
    end_station: line.end_station ?? '',
  };
}

function lineFromStationLine(line: BmrcStationLine): MetroLine {
  return {
    id: line.line_id,
    name: line.line_name,
    name_kn: line.line_name_kn,
    line_color: line.line_name,
    line_code: line.line_code,
    primary_color_code: line.color_hex ?? '#6D28D9',
    start_station: '',
    end_station: '',
  };
}

function stationSearchResult(station: BmrcStation): StationSearchResult {
  return {
    id: idForCode(station.code),
    station_name: station.name,
    station_name_kn: station.name_kn,
    station_code: station.code,
    metro_lines: station.lines.map((line) => ({
      line_id: line.line_id,
      line_code: line.line_code,
      line_name: line.line_name,
      line_color: line.line_name,
      primary_color_code: line.color_hex ?? '#6D28D9',
    })),
  };
}

function stationByLineItem(station: BmrcStation): StationByLineItem {
  return {
    id: idForCode(station.code),
    station_name: station.name,
    station_name_kn: station.name_kn,
    station_code: station.code,
    interchange: station.interchange,
  };
}

function stationDetail(station: BmrcStation): StationDetail {
  return {
    id: idForCode(station.code),
    station_code: station.code,
    station_name: station.name,
    station_name_kn: station.name_kn,
    interchange: station.interchange,
    latitude: station.latitude,
    longitude: station.longitude,
    metro_lines: station.lines.map(lineFromStationLine),
  };
}

function plannedStops(leg: BmrcLeg): PlannedStop[] {
  return leg.stations.map((station) => ({
    name: station.name,
    name_kn: station.name_kn,
  }));
}

function plannedLeg(leg: BmrcLeg): PlannedLeg {
  return {
    line_name: leg.line_name,
    line_color: leg.color_hex,
    from_station: leg.from_station.name,
    from_station_code: leg.from_station.code,
    to_station: leg.to_station.name,
    to_station_code: leg.to_station.code,
    stops: plannedStops(leg),
  };
}

function plannedJourney(plan: BmrcPlan): PlannedJourney {
  return {
    strategy: plan.strategy,
    origin: plan.from_station,
    destination: plan.to_station,
    station_count: plan.station_count,
    strategies_differ: plan.strategies_differ,
    fare: {
      bmrc: {
        zone: plan.fare.zone,
        token: plan.fare.token,
        smart_card_peak: plan.fare.smart_card_peak,
        smart_card_off_peak: plan.fare.smart_card_off_peak,
        group_ticket: plan.fare.group_ticket,
      },
    },
    legs: plan.legs.map(plannedLeg),
    interchanges: plan.interchanges.map((station) => ({ station: station.name })),
  };
}

/**
 * Reads Namma Metro's public API and shapes the answers into the view models
 * the screens already speak.
 */
export const bmrcApi = {
  async getLines(apiClient: ApiClient): Promise<MetroLine[]> {
    const lines = await apiClient.get<BmrcLine[]>(`${API_V1}/lines`);
    return lines.map(lineFromBmrc);
  },

  async getLineStations(apiClient: ApiClient, lineCode: string): Promise<StationByLineItem[]> {
    const detail = await apiClient.get<BmrcLineDetail>(
      `${API_V1}/lines/${encodeURIComponent(lineCode)}/stations`,
    );
    return detail.stations.map(stationByLineItem);
  },

  /** Every station; the app filters the list itself. */
  async getStations(apiClient: ApiClient): Promise<StationSearchResult[]> {
    const stations = await apiClient.get<BmrcStation[]>(`${API_V1}/stations/search`, {
      query: { query: '' },
    });
    return stations.map(stationSearchResult);
  },

  async getStation(apiClient: ApiClient, stationCode: string): Promise<StationDetail> {
    const station = await apiClient.get<BmrcStation>(
      `${API_V1}/stations/${encodeURIComponent(stationCode)}`,
    );
    return stationDetail(station);
  },

  async planJourney(
    apiClient: ApiClient,
    fromStationCode: string,
    toStationCode: string,
    strategy: RouteStrategy,
  ): Promise<PlannedJourney> {
    const plan = await apiClient.get<BmrcPlan>(`${API_V1}/journeys/plan`, {
      query: {
        from_station_code: fromStationCode,
        to_station_code: toStationCode,
        strategy,
      },
    });
    return plannedJourney(plan);
  },

  async getNews(apiClient: ApiClient): Promise<PassengerNotification[]> {
    const items = await apiClient.get<BmrcNewsItem[]>(`${API_V1}/news`);
    return items.map((item) => ({
      id: item.id,
      title: item.title,
      title_kn: item.title_kn,
      link_to_file: item.pdf_url,
      date: newsDate(item.from_date),
    }));
  },
};
