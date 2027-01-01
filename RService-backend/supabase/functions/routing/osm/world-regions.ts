import type { BoundingBox, LatLng } from '../bmssp/graph.types.ts';

export interface WorldRegionPreset {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly province: 'Zambales' | 'Bataan' | 'Pampanga';
  readonly center: LatLng;
  readonly zoom: number;
  readonly bbox: BoundingBox;
  readonly defaultBoundMeters: number;
  readonly bundledSnapshotPath?: string;
}

/**
 * Service-area presets strictly inside the provincial borders of
 * Bataan, Zambales (including Olongapo HUC / Subic Bay Freeport), and Pampanga.
 */
export const WORLD_REGION_PRESETS: readonly WorldRegionPreset[] = [
  {
    id: 'rshs3-olongapo',
    label: 'RSHS III · Olongapo',
    subtitle: 'Kalayaan Heights & Subic Bay Freeport, Zambales',
    province: 'Zambales',
    center: { lat: 14.8289, lng: 120.3147 },
    zoom: 15,
    bbox: { south: 14.82, west: 120.296, north: 14.838, east: 120.326 },
    defaultBoundMeters: 2500,
    bundledSnapshotPath: 'assets/routing/rshs3-olongapo-osm.json',
  },
  {
    id: 'subic-zambales',
    label: 'Subic · Zambales',
    subtitle: 'Subic Town & Bay Corridor',
    province: 'Zambales',
    center: { lat: 14.8825, lng: 120.2336 },
    zoom: 14,
    bbox: { south: 14.868, west: 120.214, north: 14.898, east: 120.252 },
    defaultBoundMeters: 2800,
  },
  {
    id: 'iba-zambales',
    label: 'Iba · Zambales',
    subtitle: 'Provincial Capital & Zambales Highway',
    province: 'Zambales',
    center: { lat: 15.327, lng: 119.978 },
    zoom: 14,
    bbox: { south: 15.312, west: 119.962, north: 15.344, east: 119.996 },
    defaultBoundMeters: 2800,
  },
  {
    id: 'dinalupihan-bataan',
    label: 'Dinalupihan · Bataan',
    subtitle: 'Bataan–Zambales–Pampanga Junction',
    province: 'Bataan',
    center: { lat: 14.8777, lng: 120.4633 },
    zoom: 14,
    bbox: { south: 14.862, west: 120.445, north: 14.894, east: 120.484 },
    defaultBoundMeters: 3000,
  },
  {
    id: 'balanga-bataan',
    label: 'Balanga · Bataan',
    subtitle: 'Provincial Capital & Roman Superhighway',
    province: 'Bataan',
    center: { lat: 14.676, lng: 120.5361 },
    zoom: 14,
    bbox: { south: 14.66, west: 120.518, north: 14.692, east: 120.556 },
    defaultBoundMeters: 2800,
  },
  {
    id: 'san-fernando-pampanga',
    label: 'San Fernando · Pampanga',
    subtitle: 'Provincial Capital & Jose Abad Santos Ave',
    province: 'Pampanga',
    center: { lat: 15.0286, lng: 120.6898 },
    zoom: 14,
    bbox: { south: 15.012, west: 120.671, north: 15.045, east: 120.71 },
    defaultBoundMeters: 3000,
  },
  {
    id: 'angeles-clark-pampanga',
    label: 'Angeles & Clark · Pampanga',
    subtitle: 'Angeles City & Clark Freeport Corridor',
    province: 'Pampanga',
    center: { lat: 15.145, lng: 120.5887 },
    zoom: 14,
    bbox: { south: 15.128, west: 120.568, north: 15.164, east: 120.61 },
    defaultBoundMeters: 3000,
  },
];

export const DEFAULT_WORLD_REGION = WORLD_REGION_PRESETS[0];

export function findRegionPreset(id: string): WorldRegionPreset | undefined {
  return WORLD_REGION_PRESETS.find((p) => p.id === id);
}
