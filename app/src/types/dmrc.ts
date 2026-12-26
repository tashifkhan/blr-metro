export type RouteStrategy = 'least-distance' | 'minimum-interchange';

export interface MetroLine {
  id: number;
  name: string;
  /** Kannada name, printed under the English one. */
  name_kn?: string;
  line_color: string;
  line_code: string;
  primary_color_code: string;
  start_station: string;
  end_station: string;
}

export interface PassengerNotification {
  id: number;
  title: string;
  title_kn?: string | null;
  link_to_file: string | null;
  date: string;
}

export interface StationLineBadge {
  line_id: number;
  line_code: string;
  line_name: string;
  line_color: string;
  primary_color_code: string;
}

export interface StationSearchResult {
  id: number;
  station_name: string;
  /** Kannada name, printed under the English one. */
  station_name_kn?: string;
  station_code: string;
  metro_lines: StationLineBadge[];
}

export interface PlannedStation {
  name: string;
  name_kn?: string | null;
  code: string;
}

/** BMRC's four published prices for one journey. */
export interface BmrcFare {
  zone: string;
  token: number;
  smart_card_peak: number;
  smart_card_off_peak: number;
  group_ticket: number;
}

export interface PlannedStop {
  name: string;
  name_kn?: string | null;
}

export interface PlannedLeg {
  line_name: string;
  line_color: string | null;
  from_station: string;
  from_station_code: string | null;
  to_station: string;
  to_station_code: string | null;
  stops: PlannedStop[];
}

/** A journey plan as the screens read it. Also the shape kept in storage. */
export interface PlannedJourney {
  strategy: RouteStrategy;
  origin: PlannedStation;
  destination: PlannedStation;
  station_count: number;
  /** False when both route preferences return the same journey. */
  strategies_differ?: boolean;
  fare: { bmrc: BmrcFare };
  legs: PlannedLeg[];
  interchanges: { station: string }[];
}

export interface StationByLineItem {
  id: number;
  station_name: string;
  station_name_kn?: string;
  station_code: string;
  interchange: boolean;
}

export interface StationDetail {
  id: number;
  station_code: string;
  station_name: string;
  station_name_kn?: string;
  interchange: boolean | null;
  latitude: number | null;
  longitude: number | null;
  metro_lines: MetroLine[];
}
