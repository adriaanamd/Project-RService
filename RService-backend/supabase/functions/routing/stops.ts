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
}

/**
 * Default RSHS III · Olongapo / Subic Bay routing stops covering the campus gate,
 * student homes, and designated morning pickup / afternoon drop-off zones.
 * Coordinates lie inside the real bundled OSM extract (rshs3-olongapo-osm.json).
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
    description: 'Residential drop-off / pickup residence',
  },
  {
    id: 'stop-home-sylvia',
    regionId: 'rshs3-olongapo',
    label: 'Student Home (M. Sylvia)',
    initials: 'H2',
    kind: 'student_home',
    lat: 14.8312,
    lng: 120.3018,
    description: 'Residential drop-off / pickup residence',
  },
];

export function stopsForRegion(regionId: string): readonly RoutingStop[] {
  return RSHS3_DEFAULT_STOPS.filter((s) => s.regionId === regionId);
}
