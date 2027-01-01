import { clampBoundingBox } from '../bmssp/geo.util.ts';
import { BoundingBox } from '../bmssp/graph.types.ts';

export const OVERPASS_HIGHWAY_REGEX =
  '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$';

export const OVERPASS_MIRRORS: readonly string[] = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
];

export const DEFAULT_OVERPASS_ATTRIBUTION = '© OpenStreetMap contributors (Overpass API)';

/**
 * Builds an Overpass QL query fetching driveable road ways and all referenced
 * node coordinates inside a clamped geographic bounding box anywhere on Earth.
 */
export function buildOverpassRoadQuery(
  rawBbox: BoundingBox,
  options?: { maxSpanDeg?: number; timeoutSeconds?: number; includeService?: boolean },
): { query: string; bbox: BoundingBox } {
  const bbox = clampBoundingBox(rawBbox, options?.maxSpanDeg ?? 0.055);
  const timeout = Math.max(10, Math.min(45, Math.floor(options?.timeoutSeconds ?? 25)));
  const hwFilter =
    options?.includeService === false
      ? '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$'
      : OVERPASS_HIGHWAY_REGEX;

  const s = bbox.south.toFixed(5);
  const w = bbox.west.toFixed(5);
  const n = bbox.north.toFixed(5);
  const e = bbox.east.toFixed(5);

  const query = `[out:json][timeout:${timeout}];(way["highway"~"${hwFilter}"]["access"!~"^(private|no)$"](${s},${w},${n},${e}););out body;>;out skel qt;`;
  return { query, bbox };
}

export function bboxCacheKey(bbox: BoundingBox): string {
  const r = (v: number) => v.toFixed(4);
  return `osm:${r(bbox.south)}:${r(bbox.west)}:${r(bbox.north)}:${r(bbox.east)}`;
}
