/**
 * Strict total-order comparison key used across BMSSP (Duan et al., 2025).
 *
 * Ordering by (dist, hops, vertexId) guarantees that even in the presence of
 * equal-length paths or zero-weight edges, every shortest-path tree edge
 * (u -> v) strictly increases the key:
 * - if w(u, v) > 0, dist(v) > dist(u);
 * - if w(u, v) = 0, dist(v) === dist(u) and hops(v) = hops(u) + 1 > hops(u).
 */
export interface BmsspKey {
  readonly dist: number;
  readonly hops: number;
  readonly vertexId: number;
}

export const INF_KEY: BmsspKey = Object.freeze({
  dist: Number.POSITIVE_INFINITY,
  hops: 0x7fffffff,
  vertexId: 0x7fffffff,
});

export function compareBmsspKey(a: BmsspKey, b: BmsspKey): number {
  if (a.dist !== b.dist) return a.dist < b.dist ? -1 : 1;
  if (a.hops !== b.hops) return a.hops < b.hops ? -1 : 1;
  if (a.vertexId !== b.vertexId) return a.vertexId < b.vertexId ? -1 : 1;
  return 0;
}

export function isKeyFinite(key: BmsspKey): boolean {
  return Number.isFinite(key.dist);
}

export function makeBoundKey(distBound: number): BmsspKey {
  if (!Number.isFinite(distBound)) return INF_KEY;
  return { dist: distBound, hops: 0, vertexId: -1 };
}

export type CostMetric = 'distance' | 'duration' | 'safest' | 'balanced';

export interface RouteOptionProfile {
  readonly id: string;
  readonly metric: CostMetric;
  readonly title: string;
  readonly shortLabel: string;
  readonly color: string;
  readonly description: string;
}

export interface RouteOption {
  readonly id: string;
  readonly metric: CostMetric;
  readonly primaryLabel: string;
  readonly badges: readonly string[];
  readonly viaRoad: string;
  readonly color: string;
  readonly sourceVertex: number;
  readonly targetVertex: number;
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  readonly deltaDurationSeconds: number;
  readonly deltaDistanceMeters: number;
  readonly coordinates: Array<[number, number]>;
  readonly steps: RouteStep[];
  readonly isRecommended: boolean;
  readonly isAlternate?: boolean;
}

export interface BmsspParameters {
  readonly n: number;
  readonly k: number;
  readonly t: number;
  readonly maxLevel: number;
}

export interface BmsspOptions {
  /** Upper bound B on distance (meters) or duration (seconds). Defaults to Infinity. */
  bound?: number;
  /** Optional initial distance offset per source vertex index. Defaults to 0. */
  sourceInitialDistances?: ReadonlyMap<number, number>;
  /** Override parameter k = floor(log2(n)^(1/3)) for testing or visualization. */
  kOverride?: number;
  /** Override parameter t = floor(log2(n)^(2/3)) for testing or visualization. */
  tOverride?: number;
  /** Override top recursion level l_max = ceil(log2(n) / t). */
  maxLevelOverride?: number;
  /** Cost metric to read from RoadGraph edge arrays. Defaults to 'distance'. */
  metric?: CostMetric;
  /** Record step-by-step execution events for Leaflet visualization. */
  recordTrace?: boolean;
  /** Maximum number of trace events to capture to bound memory usage. */
  maxTraceEvents?: number;
  /** Optional abort signal for cancelling large searches. */
  signal?: AbortSignal;
}

export interface BmsspMetrics {
  readonly algorithm: 'bmssp' | 'dijkstra';
  readonly n: number;
  readonly m: number;
  readonly sourceCount: number;
  readonly bound: number;
  readonly metric: CostMetric;
  readonly parameters: BmsspParameters;
  readonly executionMs: number;
  readonly relaxations: number;
  readonly successfulRelaxations: number;
  readonly insertOps: number;
  readonly batchPrependOps: number;
  readonly pullOps: number;
  readonly pivotCalls: number;
  readonly pivotsSelected: number;
  readonly baseCaseCalls: number;
  readonly partialExecutions: number;
  readonly maxRecursionDepth: number;
  readonly verticesCompleted: number;
  readonly verticesReached: number;
}

export type BmsspTraceEventType =
  | 'find_pivots'
  | 'base_case'
  | 'pull'
  | 'batch_prepend'
  | 'relax'
  | 'complete';

export interface BmsspTraceEvent {
  readonly step: number;
  readonly type: BmsspTraceEventType;
  readonly level: number;
  readonly bound: number;
  readonly vertices: readonly number[];
  readonly pivots?: readonly number[];
  readonly fromVertex?: number;
  readonly toVertex?: number;
}

export interface BmsspResult {
  readonly dist: Float64Array;
  readonly hops: Int32Array;
  readonly prev: Int32Array;
  readonly prevEdge: Int32Array;
  readonly sourceOf: Int32Array;
  readonly complete: Uint8Array;
  readonly boundReached: number;
  readonly completedVertices: number[];
  readonly pivotVertices: number[];
  readonly metrics: BmsspMetrics;
  readonly trace: BmsspTraceEvent[];
}

export interface RouteStep {
  readonly roadName: string;
  readonly highway: string;
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  readonly startLat: number;
  readonly startLng: number;
}

export interface ReconstructedPath {
  readonly targetVertex: number;
  readonly sourceVertex: number;
  readonly reachable: boolean;
  readonly totalCost: number;
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  readonly nodeIds: number[];
  readonly coordinates: Array<[number, number]>;
  readonly steps: RouteStep[];
}

export function computeBmsspParameters(
  n: number,
  kOverride?: number,
  tOverride?: number,
  maxLevelOverride?: number,
): BmsspParameters {
  const safeN = Math.max(1, Math.floor(n));
  const logN = safeN <= 2 ? 1 : Math.log2(safeN);
  const k = Math.max(1, kOverride ?? Math.floor(Math.cbrt(logN)));
  const t = Math.max(1, tOverride ?? Math.floor(logN ** (2 / 3)));
  const maxLevel =
    maxLevelOverride !== undefined
      ? Math.max(0, Math.floor(maxLevelOverride))
      : safeN <= 2
        ? 0
        : Math.max(0, Math.ceil(logN / t));

  return { n: safeN, k, t, maxLevel };
}
