import { BmsspResult, ReconstructedPath, RouteStep } from './bmssp.types.ts';
import { RoadGraph } from './graph.types.ts';

export interface VoronoiPartitionSummary {
  readonly sourceVertex: number;
  readonly nodeCount: number;
  readonly edgeCount: number;
  readonly maxDistanceWithinBound: number;
}

/**
 * Reconstructs the shortest road path from whichever source won `targetVertex`
 * in a single- or multi-source BMSSP run, preserving real OSM road geometry
 * and collapsing consecutive edges with the same street name into route steps.
 */
export function reconstructPath(
  graph: RoadGraph,
  result: BmsspResult,
  targetVertex: number,
  bound = Number.POSITIVE_INFINITY,
): ReconstructedPath {
  const empty: ReconstructedPath = {
    targetVertex,
    sourceVertex: -1,
    reachable: false,
    totalCost: Number.POSITIVE_INFINITY,
    distanceMeters: Number.POSITIVE_INFINITY,
    durationSeconds: Number.POSITIVE_INFINITY,
    nodeIds: [],
    coordinates: [],
    steps: [],
  };

  if (targetVertex < 0 || targetVertex >= graph.nodeCount) return empty;
  const totalCost = result.dist[targetVertex];
  if (!Number.isFinite(totalCost) || !(totalCost < bound)) return empty;

  const nodeIds: number[] = [];
  const edgeIds: number[] = [];
  const guard = new Set<number>();

  let cur = targetVertex;
  while (cur !== -1) {
    if (guard.has(cur)) return empty;
    guard.add(cur);
    nodeIds.push(cur);
    const eIdx = result.prevEdge[cur];
    if (eIdx !== -1) edgeIds.push(eIdx);
    cur = result.prev[cur];
  }

  nodeIds.reverse();
  edgeIds.reverse();

  const coordinates: Array<[number, number]> = [];
  const rawSteps: RouteStep[] = [];
  let distanceMeters = 0;
  let durationSeconds = 0;

  if (edgeIds.length === 0 && nodeIds.length === 1) {
    const u = nodeIds[0];
    coordinates.push([graph.lats[u], graph.lngs[u]]);
  } else {
    for (let i = 0; i < edgeIds.length; i++) {
      const meta = graph.edgeMeta[edgeIds[i]];
      distanceMeters += meta.distanceMeters;
      durationSeconds += meta.durationSeconds;

      const geom = meta.geometry;
      for (let g = 0; g < geom.length; g++) {
        if (i > 0 && g === 0) continue;
        coordinates.push([geom[g][0], geom[g][1]]);
      }

      const name = meta.roadName || humanizeHighway(meta.highway);
      const lastStep = rawSteps[rawSteps.length - 1];
      if (lastStep && lastStep.roadName === name && lastStep.highway === meta.highway) {
        rawSteps[rawSteps.length - 1] = {
          ...lastStep,
          distanceMeters: lastStep.distanceMeters + meta.distanceMeters,
          durationSeconds: lastStep.durationSeconds + meta.durationSeconds,
        };
      } else {
        rawSteps.push({
          roadName: name,
          highway: meta.highway,
          distanceMeters: meta.distanceMeters,
          durationSeconds: meta.durationSeconds,
          startLat: geom[0][0],
          startLng: geom[0][1],
        });
      }
    }
  }

  return {
    targetVertex,
    sourceVertex: result.sourceOf[targetVertex],
    reachable: true,
    totalCost,
    distanceMeters,
    durationSeconds,
    nodeIds,
    coordinates,
    steps: rawSteps,
  };
}

/** Reconstructs shortest paths for a batch of target vertices. */
export function reconstructPaths(
  graph: RoadGraph,
  result: BmsspResult,
  targetVertices: readonly number[],
  bound = Number.POSITIVE_INFINITY,
): ReconstructedPath[] {
  return targetVertices.map((t) => reconstructPath(graph, result, t, bound));
}

/**
 * Summarizes the multi-source Voronoi partition induced by `result.sourceOf`,
 * grouping reachable vertices and outgoing edges by nearest source shuttle.
 */
export function summarizeVoronoiPartition(
  graph: RoadGraph,
  result: BmsspResult,
  bound = Number.POSITIVE_INFINITY,
): VoronoiPartitionSummary[] {
  const bySource = new Map<
    number,
    { nodeCount: number; edgeCount: number; maxDist: number }
  >();

  for (let u = 0; u < graph.nodeCount; u++) {
    const src = result.sourceOf[u];
    const d = result.dist[u];
    if (src === -1 || !Number.isFinite(d) || !(d < bound)) continue;

    let entry = bySource.get(src);
    if (!entry) {
      entry = { nodeCount: 0, edgeCount: 0, maxDist: 0 };
      bySource.set(src, entry);
    }
    entry.nodeCount++;
    entry.edgeCount += graph.head[u + 1] - graph.head[u];
    if (d > entry.maxDist) entry.maxDist = d;
  }

  return Array.from(bySource.entries())
    .map(([sourceVertex, stats]) => ({
      sourceVertex,
      nodeCount: stats.nodeCount,
      edgeCount: stats.edgeCount,
      maxDistanceWithinBound: stats.maxDist,
    }))
    .sort((a, b) => b.nodeCount - a.nodeCount);
}

function humanizeHighway(highway: string): string {
  if (!highway || highway === 'road') return 'Unnamed road';
  return highway
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}
