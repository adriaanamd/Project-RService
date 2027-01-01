import { BoundingBox, LatLng } from '../bmssp/graph.types.ts';

export interface WorldRegionPreset {
  readonly id: string;
  readonly label: string;
  readonly subtitle: string;
  readonly center: LatLng;
  readonly zoom: number;
  readonly bbox: BoundingBox;
  readonly defaultBoundMeters: number;
  readonly bundledSnapshotPath?: string;
}

/**
 * Built-in world region presets for quickly inspecting BMSSP on real
 * OpenStreetMap road networks across RSHS III and major global cities.
 * Users can also pan/zoom anywhere on Earth and load that viewport live.
 */
export const WORLD_REGION_PRESETS: readonly WorldRegionPreset[] = [
  {
    id: 'rshs3-olongapo',
    label: 'RSHS III · Olongapo',
    subtitle: 'Kalayaan Heights & Subic Bay Freeport, PH',
    center: { lat: 14.8289, lng: 120.3147 },
    zoom: 15,
    bbox: { south: 14.82, west: 120.296, north: 14.838, east: 120.326 },
    defaultBoundMeters: 2500,
    bundledSnapshotPath: 'assets/routing/rshs3-olongapo-osm.json',
  },
  {
    id: 'bgc-manila',
    label: 'BGC · Metro Manila',
    subtitle: 'Bonifacio Global City & Makati, PH',
    center: { lat: 14.5515, lng: 121.0498 },
    zoom: 15,
    bbox: { south: 14.542, west: 121.038, north: 14.561, east: 121.061 },
    defaultBoundMeters: 2200,
  },
  {
    id: 'cebu-it-park',
    label: 'Cebu City',
    subtitle: 'Cebu IT Park & Lahug, PH',
    center: { lat: 10.3304, lng: 123.9056 },
    zoom: 15,
    bbox: { south: 10.321, west: 123.895, north: 10.34, east: 123.917 },
    defaultBoundMeters: 2000,
  },
  {
    id: 'tokyo-shibuya',
    label: 'Tokyo · Shibuya',
    subtitle: 'Shibuya & Harajuku, Japan',
    center: { lat: 35.6619, lng: 139.7016 },
    zoom: 15,
    bbox: { south: 35.654, west: 139.692, north: 35.67, east: 139.711 },
    defaultBoundMeters: 1800,
  },
  {
    id: 'london-soho',
    label: 'London · West End',
    subtitle: 'Soho & Covent Garden, UK',
    center: { lat: 51.5136, lng: -0.1319 },
    zoom: 15,
    bbox: { south: 51.506, west: -0.144, north: 51.521, east: -0.12 },
    defaultBoundMeters: 1800,
  },
  {
    id: 'nyc-midtown',
    label: 'New York · Midtown',
    subtitle: 'Manhattan Grid, USA',
    center: { lat: 40.7549, lng: -73.984 },
    zoom: 15,
    bbox: { south: 40.747, west: -73.996, north: 40.763, east: -73.972 },
    defaultBoundMeters: 2000,
  },
];

export const DEFAULT_WORLD_REGION = WORLD_REGION_PRESETS[0];

export function findRegionPreset(id: string): WorldRegionPreset | undefined {
  return WORLD_REGION_PRESETS.find((p) => p.id === id);
}
