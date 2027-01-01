import { runBmssp } from './bmssp-solver';
import {
  BmsspResult,
  CostMetric,
  ReconstructedPath,
  RouteOption,
  RouteOptionProfile,
} from './bmssp.types';
import { RoadGraph } from './graph.types';
import { reconstructPath } from './path-reconstruct';

export const ROUTE_OPTION_PROFILES: readonly RouteOptionProfile[] = [
  {
    id: 'fastest',
    metric: 'duration',
    title: 'Fastest',
    shortLabel: 'Fastest',
    color: '#0284c7',
    description: 'Minimizes estimated travel time using OSM road speed limits.',
  },
  {
    id: 'shortest',
    metric: 'distance',
    title: 'Shortest',
    shortLabel: 'Shortest',
    color: '#0f766e',
    description: 'Minimizes road distance traveled in meters.',
  },
  {
    id: 'safest',
    metric: 'safest',
    title: 'Main Roads',
    shortLabel: 'Safest',
    color: '#7c3aed',
    description: 'Favors wider arterial/collector roads and avoids narrow alleys.',
  },
  {
    id: 'balanced',
    metric: 'balanced',
    title: 'Balanced',
    shortLabel: 'Balanced',
    color: '#d97706',
    description: 'Blends ETA, fuel distance, and road comfort for school shuttles.',
  },
];

export interface DriverRouteOptionsResult {
  readonly targetVertex: number;
  readonly recommendedOptionId: string | null;
  readonly options: RouteOption[];
  readonly bmsspRuns: number;
}

function pathSignature(path: ReconstructedPath): string {
  return path.nodeIds.join('>');
}

function primaryViaRoad(path: ReconstructedPath): string {
  if (path.steps.length === 0) return 'Direct road';
  let best = path.steps[0];
  for (let i = 1; i < path.steps.length; i++) {
    if (path.steps[i].distanceMeters > best.distanceMeters) {
      best = path.steps[i];
    }
  }
  return best.roadName || 'Local road';
}

function buildPenalizedGraphView(
  graph: RoadGraph,
  penalizedNodeIds: readonly number[],
  penaltyMultiplier = 1.65,
): RoadGraph {
  const penalizedPairs = new Set<string>();
  for (let i = 1; i < penalizedNodeIds.length; i++) {
    const a = penalizedNodeIds[i - 1];
    const b = penalizedNodeIds[i];
    penalizedPairs.add(`${a}:${b}`);
    penalizedPairs.add(`${b}:${a}`);
  }

  const adjustedDurations = new Float64Array(graph.durations);
  for (let e = 0; e < graph.edgeCount; e++) {
    if (penalizedPairs.has(`${graph.from[e]}:${graph.to[e]}`)) {
      adjustedDurations[e] = graph.durations[e] * penaltyMultiplier;
    }
  }

  return {
    ...graph,
    durations: adjustedDurations,
  };
}

/**
 * Runs BMSSP across multiple road-weight profiles (Fastest ETA, Shortest Distance,
 * Safest/Main Roads, Balanced) plus a penalized-corridor alternate pass to produce
 * distinct, selectable Waze / Google Maps-style route options for the driver.
 */
export function computeDriverRouteOptions(
  graph: RoadGraph,
  sourceVertices: readonly number[],
  targetVertex: number,
  options?: { bound?: number; includeAlternatePass?: boolean; maxOptions?: number },
): DriverRouteOptionsResult {
  const bound = options?.bound ?? Number.POSITIVE_INFINITY;
  const maxOptions = options?.maxOptions ?? 4;
  let bmsspRuns = 0;

  if (graph.nodeCount === 0 || sourceVertices.length === 0 || targetVertex < 0) {
    return { targetVertex, recommendedOptionId: null, options: [], bmsspRuns: 0 };
  }

  const candidates: Array<{
    id: string;
    metric: CostMetric;
    label: string;
    color: string;
    path: ReconstructedPath;
    isAlternate?: boolean;
    customVia?: string;
  }> = [];

  let fastestResult: BmsspResult | null = null;
  let fastestPath: ReconstructedPath | null = null;

  for (const profile of ROUTE_OPTION_PROFILES) {
    const res = runBmssp(graph, sourceVertices, {
      metric: profile.metric,
      bound: profile.metric === 'distance' ? bound : Number.POSITIVE_INFINITY,
    });
    bmsspRuns++;
    const path = reconstructPath(graph, res, targetVertex);
    if (!path.reachable) continue;

    if (profile.id === 'fastest') {
      fastestResult = res;
      fastestPath = path;
    }

    candidates.push({
      id: profile.id,
      metric: profile.metric,
      label: profile.shortLabel,
      color: profile.color,
      path,
    });
  }

  // Penalized-corridor alternate pass (Google Maps / Waze style fallback option)
  // when a single dominant highway wins multiple weight profiles.
  if (
    options?.includeAlternatePass !== false &&
    fastestResult &&
    fastestPath &&
    fastestPath.nodeIds.length >= 2
  ) {
    const mainRoad = primaryViaRoad(fastestPath);
    const altGraph = buildPenalizedGraphView(graph, fastestPath.nodeIds, 1.75);
    const altRes = runBmssp(altGraph, sourceVertices, { metric: 'duration' });
    bmsspRuns++;
    const altPath = reconstructPath(graph, altRes, targetVertex);
    if (
      altPath.reachable &&
      altPath.durationSeconds <= fastestPath.durationSeconds * 2.1 &&
      pathSignature(altPath) !== pathSignature(fastestPath)
    ) {
      const altVia = primaryViaRoad(altPath);
      candidates.push({
        id: 'alternate',
        metric: 'duration',
        label: 'Alternate',
        color: '#475569',
        path: altPath,
        isAlternate: true,
        customVia: altVia !== mainRoad ? altVia : `Avoids ${mainRoad}`,
      });
    }
  }

  if (candidates.length === 0) {
    return { targetVertex, recommendedOptionId: null, options: [], bmsspRuns };
  }

  // Deduplicate identical road sequences while preserving all winning weight badges.
  const bySig = new Map<
    string,
    {
      id: string;
      metric: CostMetric;
      primaryLabel: string;
      badges: string[];
      color: string;
      path: ReconstructedPath;
      isAlternate?: boolean;
      customVia?: string;
    }
  >();

  for (const c of candidates) {
    const sig = pathSignature(c.path);
    const existing = bySig.get(sig);
    if (existing) {
      if (!existing.badges.includes(c.label)) {
        existing.badges.push(c.label);
      }
      continue;
    }
    bySig.set(sig, {
      id: c.id,
      metric: c.metric,
      primaryLabel: c.label,
      badges: [c.label],
      color: c.color,
      path: c.path,
      isAlternate: c.isAlternate,
      customVia: c.customVia,
    });
  }

  const deduped = Array.from(bySig.values());
  let minDuration = Number.POSITIVE_INFINITY;
  let minDistance = Number.POSITIVE_INFINITY;
  for (const d of deduped) {
    if (d.path.durationSeconds < minDuration) minDuration = d.path.durationSeconds;
    if (d.path.distanceMeters < minDistance) minDistance = d.path.distanceMeters;
  }

  // Sort recommended (fastest) first, then ascending ETA.
  deduped.sort((a, b) => a.path.durationSeconds - b.path.durationSeconds);
  const sliced = deduped.slice(0, maxOptions);

  const built: RouteOption[] = sliced.map((entry, idx) => ({
    id: entry.id,
    metric: entry.metric,
    primaryLabel: entry.primaryLabel,
    badges: entry.badges,
    viaRoad: entry.customVia ?? primaryViaRoad(entry.path),
    color: idx === 0 ? '#0284c7' : entry.color,
    sourceVertex: entry.path.sourceVertex,
    targetVertex: entry.path.targetVertex,
    distanceMeters: entry.path.distanceMeters,
    durationSeconds: entry.path.durationSeconds,
    deltaDurationSeconds: Math.max(0, entry.path.durationSeconds - minDuration),
    deltaDistanceMeters: entry.path.distanceMeters - minDistance,
    coordinates: entry.path.coordinates,
    steps: entry.path.steps,
    isRecommended: idx === 0,
    isAlternate: entry.isAlternate,
  }));

  return {
    targetVertex,
    recommendedOptionId: built[0]?.id ?? null,
    options: built,
    bmsspRuns,
  };
}
