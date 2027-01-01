import {
  BoundingBox,
  GraphEdgeInput,
  GraphEdgeMeta,
  GraphNodeInput,
  RoadGraph,
  RoadGraphMetadata,
} from './graph.types.ts';

const MIN_POSITIVE_WEIGHT = 1e-6;

/**
 * Builds a compact CSR-encoded directed RoadGraph from node and edge arrays.
 * Validates indices, skips self-loops, and enforces strictly non-negative finite weights.
 */
export function buildRoadGraph(
  nodes: readonly GraphNodeInput[],
  edges: readonly GraphEdgeInput[],
  metadata?: Partial<RoadGraphMetadata>,
): RoadGraph {
  const nodeCount = nodes.length;
  const nodeIds: string[] = new Array(nodeCount);
  const osmNodeIds = new Float64Array(nodeCount);
  const lats = new Float64Array(nodeCount);
  const lngs = new Float64Array(nodeCount);

  let south = Number.POSITIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  let west = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;

  for (let i = 0; i < nodeCount; i++) {
    const node = nodes[i];
    nodeIds[i] = node.id ?? `n${i}`;
    osmNodeIds[i] = node.osmId ?? -1;
    lats[i] = node.lat;
    lngs[i] = node.lng;
    if (node.lat < south) south = node.lat;
    if (node.lat > north) north = node.lat;
    if (node.lng < west) west = node.lng;
    if (node.lng > east) east = node.lng;
  }

  const validEdges: GraphEdgeInput[] = [];
  const outDegrees = new Int32Array(nodeCount);

  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (
      e.from < 0 ||
      e.from >= nodeCount ||
      e.to < 0 ||
      e.to >= nodeCount ||
      e.from === e.to
    ) {
      continue;
    }
    if (!Number.isFinite(e.distanceMeters) || e.distanceMeters < 0) {
      continue;
    }
    validEdges.push(e);
    outDegrees[e.from]++;
  }

  const edgeCount = validEdges.length;
  const head = new Int32Array(nodeCount + 1);
  for (let i = 0; i < nodeCount; i++) {
    head[i + 1] = head[i] + outDegrees[i];
  }

  const cursor = new Int32Array(head);
  const to = new Int32Array(edgeCount);
  const from = new Int32Array(edgeCount);
  const distances = new Float64Array(edgeCount);
  const durations = new Float64Array(edgeCount);
  const edgeMeta: GraphEdgeMeta[] = new Array(edgeCount);

  for (let i = 0; i < edgeCount; i++) {
    const e = validEdges[i];
    const slot = cursor[e.from]++;
    const safeDist = e.distanceMeters === 0 ? 0 : Math.max(MIN_POSITIVE_WEIGHT, e.distanceMeters);
    const rawDuration = e.durationSeconds ?? e.distanceMeters;
    const safeDur =
      !Number.isFinite(rawDuration) || rawDuration < 0
        ? safeDist
        : rawDuration === 0
          ? 0
          : Math.max(MIN_POSITIVE_WEIGHT, rawDuration);
    const geometry: ReadonlyArray<readonly [number, number]> =
      e.geometry && e.geometry.length >= 2
        ? e.geometry
        : [
            [lats[e.from], lngs[e.from]],
            [lats[e.to], lngs[e.to]],
          ];

    from[slot] = e.from;
    to[slot] = e.to;
    distances[slot] = safeDist;
    durations[slot] = safeDur;
    edgeMeta[slot] = {
      edgeId: slot,
      from: e.from,
      to: e.to,
      distanceMeters: safeDist,
      durationSeconds: safeDur,
      roadName: e.roadName ?? '',
      highway: e.highway ?? 'road',
      maxSpeedKph: e.maxSpeedKph ?? 40,
      oneway: e.oneway ?? true,
      osmWayId: e.osmWayId,
      geometry,
    };
  }

  const fallbackBbox: BoundingBox =
    nodeCount > 0
      ? { south, west, north, east }
      : { south: 0, west: 0, north: 0, east: 0 };

  const fullMetadata: RoadGraphMetadata = {
    source: metadata?.source ?? 'synthetic',
    regionLabel: metadata?.regionLabel ?? 'Unnamed Graph',
    bbox: metadata?.bbox ?? fallbackBbox,
    fetchedAt: metadata?.fetchedAt ?? new Date().toISOString(),
    attribution: metadata?.attribution ?? 'Synthetic graph',
    mirrorUsed: metadata?.mirrorUsed,
    wayCount: metadata?.wayCount,
    originalNodeCount: metadata?.originalNodeCount ?? nodeCount,
    connectedComponentRatio: metadata?.connectedComponentRatio,
  };

  return {
    nodeCount,
    edgeCount,
    nodeIds,
    osmNodeIds,
    lats,
    lngs,
    head,
    to,
    from,
    distances,
    durations,
    edgeMeta,
    metadata: fullMetadata,
  };
}

/**
 * Computes maximum out-degree and average out-degree for diagnostics and
 * constant-degree transform inspection.
 */
export function computeDegreeStats(graph: RoadGraph): {
  maxOutDegree: number;
  avgOutDegree: number;
  isolatedNodes: number;
} {
  if (graph.nodeCount === 0) {
    return { maxOutDegree: 0, avgOutDegree: 0, isolatedNodes: 0 };
  }
  const inDegree = new Int32Array(graph.nodeCount);
  for (let e = 0; e < graph.edgeCount; e++) {
    inDegree[graph.to[e]]++;
  }
  let maxOut = 0;
  let isolated = 0;
  for (let u = 0; u < graph.nodeCount; u++) {
    const out = graph.head[u + 1] - graph.head[u];
    if (out > maxOut) maxOut = out;
    if (out === 0 && inDegree[u] === 0) isolated++;
  }
  return {
    maxOutDegree: maxOut,
    avgOutDegree: graph.edgeCount / graph.nodeCount,
    isolatedNodes: isolated,
  };
}
