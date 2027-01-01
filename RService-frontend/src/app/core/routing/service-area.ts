import { BoundingBox, LatLng } from './bmssp/graph.types';
import {
  ProvinceBoundaryPolygon,
  SERVICE_AREA_ATTRIBUTION,
  SERVICE_AREA_BBOX,
  SERVICE_AREA_NAME,
  SERVICE_AREA_POLYGONS,
} from './service-area-data';

export {
  type ProvinceBoundaryPolygon,
  SERVICE_AREA_ATTRIBUTION,
  SERVICE_AREA_BBOX,
  SERVICE_AREA_NAME,
  SERVICE_AREA_POLYGONS,
};

function pointInRing(
  lat: number,
  lng: number,
  ring: ReadonlyArray<readonly [number, number]>,
): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const yi = ring[i][0];
    const xi = ring[i][1];
    const yj = ring[j][0];
    const xj = ring[j][1];
    const intersects =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

/**
 * Returns the province boundary polygon containing `(lat, lng)` (Bataan, Zambales,
 * Pampanga, or Olongapo HUC grouped under Zambales), or `null` if outside.
 */
export function findProvinceForPoint(lat: number, lng: number): ProvinceBoundaryPolygon | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (
    lat < SERVICE_AREA_BBOX.south ||
    lat > SERVICE_AREA_BBOX.north ||
    lng < SERVICE_AREA_BBOX.west ||
    lng > SERVICE_AREA_BBOX.east
  ) {
    return null;
  }

  for (const poly of SERVICE_AREA_POLYGONS) {
    if (
      lat < poly.bbox.south ||
      lat > poly.bbox.north ||
      lng < poly.bbox.west ||
      lng > poly.bbox.east
    ) {
      continue;
    }
    if (poly.rings.some((ring) => pointInRing(lat, lng, ring))) {
      return poly;
    }
  }
  return null;
}

export function isInsideServiceArea(lat: number, lng: number): boolean {
  return findProvinceForPoint(lat, lng) !== null;
}

export function bboxIntersectsServiceArea(bbox: BoundingBox): boolean {
  return !(
    bbox.north < SERVICE_AREA_BBOX.south ||
    bbox.south > SERVICE_AREA_BBOX.north ||
    bbox.east < SERVICE_AREA_BBOX.west ||
    bbox.west > SERVICE_AREA_BBOX.east
  );
}

export function clampBboxToServiceArea(bbox: BoundingBox): BoundingBox | null {
  if (!bboxIntersectsServiceArea(bbox)) return null;
  const south = Math.max(SERVICE_AREA_BBOX.south, bbox.south);
  const north = Math.min(SERVICE_AREA_BBOX.north, bbox.north);
  const west = Math.max(SERVICE_AREA_BBOX.west, bbox.west);
  const east = Math.min(SERVICE_AREA_BBOX.east, bbox.east);
  if (south >= north || west >= east) return null;
  return { south, west, north, east };
}

export function validatePointsInServiceArea(points: readonly LatLng[]): {
  valid: boolean;
  invalidIndex: number;
} {
  for (let i = 0; i < points.length; i++) {
    if (!isInsideServiceArea(points[i].lat, points[i].lng)) {
      return { valid: false, invalidIndex: i };
    }
  }
  return { valid: true, invalidIndex: -1 };
}

/** Slight visual margin around the outer Bataan–Zambales–Pampanga border for Leaflet maxBounds. */
export const SERVICE_AREA_MAP_BOUNDS: [[number, number], [number, number]] = [
  [SERVICE_AREA_BBOX.south - 0.04, SERVICE_AREA_BBOX.west - 0.04],
  [SERVICE_AREA_BBOX.north + 0.04, SERVICE_AREA_BBOX.east + 0.04],
];
