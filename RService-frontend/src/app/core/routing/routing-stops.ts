export type RoutingStopKind =
  | 'shuttle'
  | 'campus'
  | 'student_home'
  | 'pickup_zone'
  | 'dropoff_zone';

export type TripDirection = 'multi_stop' | 'to_school' | 'to_home';

export interface RoutingStop {
  readonly id: string;
  readonly regionId: string;
  readonly label: string;
  readonly initials: string;
  readonly kind: RoutingStopKind;
  readonly lat: number;
  readonly lng: number;
  readonly description?: string;
  readonly isCustom?: boolean;
}

export const STOP_KIND_META: Record<
  RoutingStopKind,
  { readonly label: string; readonly short: string; readonly color: string; readonly badgePrefix: string }
> = {
  shuttle: { label: 'Shuttle', short: 'Shuttle', color: '#0f766e', badgePrefix: 'S' },
  campus: { label: 'Campus', short: 'Campus', color: '#1d4ed8', badgePrefix: 'C' },
  student_home: { label: 'Student Home', short: 'Home', color: '#7c3aed', badgePrefix: 'H' },
  pickup_zone: { label: 'Pickup Zone', short: 'Pickup', color: '#d97706', badgePrefix: 'P' },
  dropoff_zone: { label: 'Drop-off Zone', short: 'Drop-off', color: '#be123c', badgePrefix: 'D' },
};

/**
 * Default RSHS III · Olongapo / Subic Bay stops including the school campus gate,
 * student homes, and designated pickup / drop-off zones (coordinates lie inside
 * the genuine bundled OSM snapshot rshs3-olongapo-osm.json).
 */
export const RSHS3_DEFAULT_STOPS: readonly RoutingStop[] = [
  {
    id: 'stop-campus-rshs3',
    regionId: 'rshs3-olongapo',
    label: 'RSHS III Campus Gate',
    initials: 'C1',
    kind: 'campus',
    lat: 14.8289,
    lng: 120.3147,
    description: 'Regional Science High School III main gate (Kalayaan Heights)',
  },
  {
    id: 'stop-pickup-kalayaan',
    regionId: 'rshs3-olongapo',
    label: 'Kalayaan Pickup Zone',
    initials: 'PK',
    kind: 'pickup_zone',
    lat: 14.8278,
    lng: 120.3122,
    description: 'Kalayaan Heights morning shuttle pickup bay',
  },
  {
    id: 'stop-pickup-binictican',
    regionId: 'rshs3-olongapo',
    label: 'Binictican Pickup Zone',
    initials: 'PB',
    kind: 'pickup_zone',
    lat: 14.8323,
    lng: 120.3036,
    description: 'Binictican Drive waiting shed pickup point',
  },
  {
    id: 'stop-dropoff-rizal',
    regionId: 'rshs3-olongapo',
    label: 'Rizal Hwy Drop-off Zone',
    initials: 'DR',
    kind: 'dropoff_zone',
    lat: 14.8256,
    lng: 120.3059,
    description: 'Rizal Highway afternoon drop-off point',
  },
  {
    id: 'stop-dropoff-argonaut',
    regionId: 'rshs3-olongapo',
    label: 'Argonaut Drop-off Zone',
    initials: 'DA',
    kind: 'dropoff_zone',
    lat: 14.8299,
    lng: 120.3091,
    description: 'Argonaut Highway corridor drop-off stop',
  },
  {
    id: 'stop-home-king',
    regionId: 'rshs3-olongapo',
    label: 'Student Home (J. King)',
    initials: 'H1',
    kind: 'student_home',
    lat: 14.8264,
    lng: 120.3095,
    description: 'Residential pickup / drop-off residence',
  },
  {
    id: 'stop-home-sylvia',
    regionId: 'rshs3-olongapo',
    label: 'Student Home (M. Sylvia)',
    initials: 'H2',
    kind: 'student_home',
    lat: 14.8312,
    lng: 120.3018,
    description: 'Residential pickup / drop-off residence',
  },
];

const CUSTOM_STOPS_STORAGE_KEY = 'rservice_saved_routing_stops_v1';

export function loadSavedCustomStops(): RoutingStop[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CUSTOM_STOPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is RoutingStop =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof (s as RoutingStop).id === 'string' &&
        Number.isFinite((s as RoutingStop).lat) &&
        Number.isFinite((s as RoutingStop).lng),
    );
  } catch {
    return [];
  }
}

export function saveCustomStops(stops: readonly RoutingStop[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const customOnly = stops.filter((s) => s.isCustom);
    localStorage.setItem(CUSTOM_STOPS_STORAGE_KEY, JSON.stringify(customOnly));
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function getDefaultStopsForRegion(regionId: string): RoutingStop[] {
  return RSHS3_DEFAULT_STOPS.filter((s) => s.regionId === regionId).map((s) => ({ ...s }));
}

export function formatStopKindLabel(kind: RoutingStopKind | undefined): string {
  if (!kind) return 'Stop';
  return STOP_KIND_META[kind]?.short ?? 'Stop';
}

export function colorForStopKind(kind: RoutingStopKind | undefined): string {
  if (!kind) return '#334155';
  return STOP_KIND_META[kind]?.color ?? '#334155';
}
