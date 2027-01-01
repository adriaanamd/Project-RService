import { BmsspResult } from './bmssp.types.ts';
import { GraphEdgeInput, GraphNodeInput, RoadGraph } from './graph.types.ts';
import { buildRoadGraph } from './road-graph.builder.ts';

export interface ConstantDegreeTransform {
  readonly graph: RoadGraph;
  /** Maps each original vertex index `u` to its entry clone index in the transformed graph. */
  readonly originalToEntry: Int32Array;
  /** Maps each transformed vertex index back to the original vertex index. */
  readonly transformedToOriginal: Int32Array;
}

/**
 * Constant-degree directed graph transformation from Section 2 of Duan et al. (2025).
 *
 * Replaces every high-degree vertex `u` with a zero-weight directed cycle of clones
 * so that every vertex in the resulting graph has out-degree <= 2 and in-degree <= 2
 * while preserving exact shortest-path distances between all original vertices.
 */
export function toConstantDegreeGraph(original: RoadGraph): ConstantDegreeTransform {
  const n = original.nodeCount;
  const inEdges: Array<number[]> = Array.from({ length: n }, () => []);
  const outEdges: Array<number[]> = Array.from({ length: n }, () => []);

  for (let u = 0; u < n; u++) {
    for (let e = original.head[u]; e < original.head[u + 1]; e++) {
      outEdges[u].push(e);
      inEdges[original.to[e]].push(e);
    }
  }

  const nodes: GraphNodeInput[] = [];
  const transformedToOriginalList: number[] = [];
  const originalToEntry = new Int32Array(n);
  const inSlotNode = new Int32Array(original.edgeCount);
  const outSlotNode = new Int32Array(original.edgeCount);
  inSlotNode.fill(-1);
  outSlotNode.fill(-1);

  const cycleStarts = new Int32Array(n);
  const cycleLengths = new Int32Array(n);

  for (let u = 0; u < n; u++) {
    const ins = inEdges[u];
    const outs = outEdges[u];
    const totalSlots = Math.max(1, ins.length + outs.length);
    const startIdx = nodes.length;
    cycleStarts[u] = startIdx;
    cycleLengths[u] = totalSlots;
    originalToEntry[u] = startIdx;

    for (let i = 0; i < totalSlots; i++) {
      nodes.push({
        id: `${original.nodeIds[u]}#${i}`,
        lat: original.lats[u],
        lng: original.lngs[u],
        osmId: original.osmNodeIds[u],
      });
      transformedToOriginalList.push(u);
    }

    for (let i = 0; i < ins.length; i++) {
      inSlotNode[ins[i]] = startIdx + i;
    }
    for (let j = 0; j < outs.length; j++) {
      outSlotNode[outs[j]] = startIdx + ins.length + j;
    }
  }

  const edges: GraphEdgeInput[] = [];

  // Connect each vertex's clones into a directed 0-weight cycle (out-deg 1, in-deg 1).
  for (let u = 0; u < n; u++) {
    const startIdx = cycleStarts[u];
    const len = cycleLengths[u];
    if (len <= 1) continue;
    for (let i = 0; i < len; i++) {
      edges.push({
        from: startIdx + i,
        to: startIdx + ((i + 1) % len),
        distanceMeters: 0,
        durationSeconds: 0,
        highway: 'virtual_cycle',
        oneway: true,
      });
    }
  }

  // Re-attach every original edge from its source out-slot to its destination in-slot.
  for (let e = 0; e < original.edgeCount; e++) {
    const meta = original.edgeMeta[e];
    edges.push({
      from: outSlotNode[e],
      to: inSlotNode[e],
      distanceMeters: meta.distanceMeters,
      durationSeconds: meta.durationSeconds,
      geometry: meta.geometry,
      roadName: meta.roadName,
      highway: meta.highway,
      maxSpeedKph: meta.maxSpeedKph,
      oneway: meta.oneway,
      osmWayId: meta.osmWayId,
    });
  }

  const graph = buildRoadGraph(nodes, edges, {
    ...original.metadata,
    regionLabel: `${original.metadata.regionLabel} (constant-degree)`,
    originalNodeCount: original.nodeCount,
  });

  return {
    graph,
    originalToEntry,
    transformedToOriginal: Int32Array.from(transformedToOriginalList),
  };
}

/**
 * Projects shortest-path distances computed on a constant-degree transformed graph
 * back onto the original vertex indices.
 */
export function projectConstantDegreeDistances(
  transform: ConstantDegreeTransform,
  result: BmsspResult,
): Float64Array {
  const n = transform.originalToEntry.length;
  const dist = new Float64Array(n);
  dist.fill(Number.POSITIVE_INFINITY);

  for (let v = 0; v < transform.transformedToOriginal.length; v++) {
    const orig = transform.transformedToOriginal[v];
    if (result.dist[v] < dist[orig]) {
      dist[orig] = result.dist[v];
    }
  }
  return dist;
}
