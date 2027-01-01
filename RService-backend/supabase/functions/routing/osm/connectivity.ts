import { GraphEdgeInput, GraphNodeInput, RoadGraph } from '../bmssp/graph.types.ts';
import { buildRoadGraph } from '../bmssp/road-graph.builder.ts';

export interface ConnectivityReport {
  readonly componentCount: number;
  readonly largestComponentSize: number;
  readonly totalNodes: number;
  readonly coverageRatio: number;
}

/**
 * Computes weakly connected components of a directed road graph via iterative
 * BFS/flood-fill (treating directed edges as undirected links).
 */
export function analyzeWeakConnectivity(graph: RoadGraph): {
  report: ConnectivityReport;
  componentOf: Int32Array;
  largestComponentId: number;
} {
  const n = graph.nodeCount;
  const componentOf = new Int32Array(n);
  componentOf.fill(-1);

  if (n === 0) {
    return {
      report: {
        componentCount: 0,
        largestComponentSize: 0,
        totalNodes: 0,
        coverageRatio: 0,
      },
      componentOf,
      largestComponentId: -1,
    };
  }

  // Build reverse adjacency lists for weak connectivity traversal.
  const undirAdj: number[][] = Array.from({ length: n }, () => []);
  for (let u = 0; u < n; u++) {
    for (let e = graph.head[u]; e < graph.head[u + 1]; e++) {
      const v = graph.to[e];
      undirAdj[u].push(v);
      undirAdj[v].push(u);
    }
  }

  let componentCount = 0;
  let largestComponentId = 0;
  let largestComponentSize = 0;

  for (let start = 0; start < n; start++) {
    if (componentOf[start] !== -1) continue;
    const compId = componentCount++;
    let size = 0;
    const queue = [start];
    componentOf[start] = compId;

    while (queue.length > 0) {
      const u = queue.pop()!;
      size++;
      const neighbors = undirAdj[u];
      for (let i = 0; i < neighbors.length; i++) {
        const v = neighbors[i];
        if (componentOf[v] === -1) {
          componentOf[v] = compId;
          queue.push(v);
        }
      }
    }

    if (size > largestComponentSize) {
      largestComponentSize = size;
      largestComponentId = compId;
    }
  }

  return {
    report: {
      componentCount,
      largestComponentSize,
      totalNodes: n,
      coverageRatio: n > 0 ? largestComponentSize / n : 0,
    },
    componentOf,
    largestComponentId,
  };
}

/**
 * Extracts only the largest weakly connected component so GPS snaps never land
 * on disconnected private driveways or map-edge stubs.
 */
export function extractLargestComponent(graph: RoadGraph): RoadGraph {
  if (graph.nodeCount <= 1) return graph;
  const { report, componentOf, largestComponentId } = analyzeWeakConnectivity(graph);
  if (report.componentCount <= 1) {
    return {
      ...graph,
      metadata: {
        ...graph.metadata,
        originalNodeCount: graph.nodeCount,
        connectedComponentRatio: 1,
      },
    };
  }

  const remap = new Int32Array(graph.nodeCount);
  remap.fill(-1);
  const nodes: GraphNodeInput[] = [];

  for (let u = 0; u < graph.nodeCount; u++) {
    if (componentOf[u] !== largestComponentId) continue;
    remap[u] = nodes.length;
    nodes.push({
      id: graph.nodeIds[u],
      lat: graph.lats[u],
      lng: graph.lngs[u],
      osmId: graph.osmNodeIds[u],
    });
  }

  const edges: GraphEdgeInput[] = [];
  for (let e = 0; e < graph.edgeCount; e++) {
    const newFrom = remap[graph.from[e]];
    const newTo = remap[graph.to[e]];
    if (newFrom === -1 || newTo === -1) continue;
    const meta = graph.edgeMeta[e];
    edges.push({
      from: newFrom,
      to: newTo,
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

  return buildRoadGraph(nodes, edges, {
    ...graph.metadata,
    originalNodeCount: graph.nodeCount,
    connectedComponentRatio: report.coverageRatio,
  });
}
