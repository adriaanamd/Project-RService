export type OnewayMode = 'both' | 'forward' | 'reverse';

export const DRIVEABLE_HIGHWAY_TYPES = new Set<string>([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'service',
  'motorway_link',
  'trunk_link',
  'primary_link',
  'secondary_link',
  'tertiary_link',
  'road',
]);

const DEFAULT_SPEED_KPH: Record<string, number> = {
  motorway: 80,
  motorway_link: 50,
  trunk: 65,
  trunk_link: 45,
  primary: 55,
  primary_link: 40,
  secondary: 45,
  secondary_link: 35,
  tertiary: 38,
  tertiary_link: 30,
  unclassified: 32,
  residential: 28,
  living_street: 15,
  service: 18,
  road: 30,
};

const BLOCKED_ACCESS = new Set<string>(['private', 'no']);

/** Returns true if an OSM way's tags represent a publicly driveable road segment. */
export function isDriveableWay(tags: Record<string, string> | undefined): boolean {
  if (!tags) return false;
  const hw = tags['highway'];
  if (!hw || !DRIVEABLE_HIGHWAY_TYPES.has(hw)) return false;

  const access = tags['access'];
  const motorVehicle = tags['motor_vehicle'];
  if (motorVehicle && BLOCKED_ACCESS.has(motorVehicle)) return false;
  if (!motorVehicle && access && BLOCKED_ACCESS.has(access)) return false;
  if (tags['area'] === 'yes') return false;
  return true;
}

/**
 * Resolves directional travel rules from OSM `oneway`, `junction`, and `highway` tags.
 */
export function parseOnewayMode(tags: Record<string, string>): OnewayMode {
  const raw = tags['oneway']?.toLowerCase().trim();
  if (raw === '-1' || raw === 'reverse') return 'reverse';
  if (raw === 'yes' || raw === 'true' || raw === '1') return 'forward';
  if (raw === 'no' || raw === 'false' || raw === '0' || raw === 'reversible') return 'both';

  // OSM convention: roundabouts and motorways imply one-way forward unless explicitly overridden.
  if (tags['junction'] === 'roundabout' || tags['junction'] === 'circular') {
    return 'forward';
  }
  if (tags['highway'] === 'motorway' || tags['highway'] === 'motorway_link') {
    return 'forward';
  }
  return 'both';
}

/**
 * Parses OSM `maxspeed` values (`"60"`, `"40 km/h"`, `"30 mph"`, `"PH:urban"`)
 * falling back to sensible defaults per highway class.
 */
export function parseMaxSpeedKph(tags: Record<string, string>): number {
  const raw = tags['maxspeed']?.toLowerCase().trim();
  if (raw) {
    const mphMatch = raw.match(/^(\d+(?:\.\d+)?)\s*mph$/);
    if (mphMatch) {
      return Math.max(5, Math.min(130, Number(mphMatch[1]) * 1.60934));
    }
    const numMatch = raw.match(/^(\d+(?:\.\d+)?)(?:\s*(?:km\/h|kph|kmh))?$/);
    if (numMatch) {
      return Math.max(5, Math.min(130, Number(numMatch[1])));
    }
  }
  return DEFAULT_SPEED_KPH[tags['highway']] ?? 30;
}

export function resolveRoadName(tags: Record<string, string>): string {
  return (
    tags['name']?.trim() ||
    tags['official_name']?.trim() ||
    tags['ref']?.trim() ||
    ''
  );
}
