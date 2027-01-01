import { BoundingBox, LatLng } from './graph.types.ts';

const EARTH_RADIUS_METERS = 6_371_008.8;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/** Great-circle Haversine distance in meters between two WGS84 points. */
export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;
  const dPhi = (lat2 - lat1) * DEG_TO_RAD;
  const dLambda = (lng2 - lng1) * DEG_TO_RAD;
  const sinPhi = Math.sin(dPhi * 0.5);
  const sinLambda = Math.sin(dLambda * 0.5);
  const a = sinPhi * sinPhi + Math.cos(phi1) * Math.cos(phi2) * sinLambda * sinLambda;
  const clamped = Math.min(1, Math.max(0, a));
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(clamped));
}

/** Initial compass bearing in degrees [0, 360) from point 1 to point 2. */
export function computeBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;
  const dLambda = (lng2 - lng1) * DEG_TO_RAD;
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const deg = Math.atan2(y, x) * RAD_TO_DEG;
  return (deg + 360) % 360;
}

export function bboxContains(bbox: BoundingBox, point: LatLng): boolean {
  return (
    point.lat >= bbox.south &&
    point.lat <= bbox.north &&
    point.lng >= bbox.west &&
    point.lng <= bbox.east
  );
}

export function bboxCenter(bbox: BoundingBox): LatLng {
  return {
    lat: (bbox.south + bbox.north) * 0.5,
    lng: (bbox.west + bbox.east) * 0.5,
  };
}

/** Approximate geographic area of a bounding box in square kilometers. */
export function bboxAreaKm2(bbox: BoundingBox): number {
  const heightMeters = haversineMeters(bbox.south, bbox.west, bbox.north, bbox.west);
  const midLat = (bbox.south + bbox.north) * 0.5;
  const widthMeters = haversineMeters(midLat, bbox.west, midLat, bbox.east);
  return (heightMeters * widthMeters) / 1_000_000;
}

/**
 * Clamps a bounding box around its center so that neither latitude span nor
 * longitude span exceeds `maxSpanDeg`, preventing runaway Overpass API queries.
 */
export function clampBoundingBox(bbox: BoundingBox, maxSpanDeg = 0.08): BoundingBox {
  const center = bboxCenter(bbox);
  const latSpan = Math.min(maxSpanDeg, Math.max(0.002, Math.abs(bbox.north - bbox.south)));
  const lngSpan = Math.min(maxSpanDeg, Math.max(0.002, Math.abs(bbox.east - bbox.west)));
  const halfLat = latSpan * 0.5;
  const halfLng = lngSpan * 0.5;
  return {
    south: Math.max(-85, Number((center.lat - halfLat).toFixed(5))),
    north: Math.min(85, Number((center.lat + halfLat).toFixed(5))),
    west: Math.max(-180, Number((center.lng - halfLng).toFixed(5))),
    east: Math.min(180, Number((center.lng + halfLng).toFixed(5))),
  };
}

export function expandBoundingBox(bbox: BoundingBox, paddingDeg: number): BoundingBox {
  return {
    south: Math.max(-85, bbox.south - paddingDeg),
    north: Math.min(85, bbox.north + paddingDeg),
    west: Math.max(-180, bbox.west - paddingDeg),
    east: Math.min(180, bbox.east + paddingDeg),
  };
}

export function polylineLengthMeters(coords: ReadonlyArray<readonly [number, number]>): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    total += haversineMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }
  return total;
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return 'Unreachable';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '—';
  const rounded = Math.max(0, Math.round(seconds));
  if (rounded < 60) return `${rounded} s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return secs === 0 ? `${mins} min` : `${mins}m ${secs}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}
