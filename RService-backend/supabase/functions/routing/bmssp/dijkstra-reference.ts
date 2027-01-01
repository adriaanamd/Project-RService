import {
  BmsspKey,
  BmsspMetrics,
  BmsspOptions,
  BmsspResult,
  compareBmsspKey,
  computeBmsspParameters,
  makeBoundKey,
} from './bmssp.types.ts';
import { getEdgeWeights, RoadGraph } from './graph.types.ts';
import { MinBinaryHeap } from './min-heap.ts';

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export interface AlgorithmParityReport {
  readonly exactMatch: boolean;
  readonly checkedVertices: number;
  readonly mismatchedVertices: number;
  readonly maxAbsError: number;
  readonly sampleMismatchVertex: number | null;
}

/**
 * Standard bounded multi-source Dijkstra using an indexed binary min-heap.
 * Serves as the exact correctness oracle and performance baseline for BMSSP.
 */
export function runDijkstraBounded(
  graph: RoadGraph,
  sources: readonly number[],
  options: BmsspOptions = {},
): BmsspResult {
  const startTime = nowMs();
  const metric = options.metric ?? 'distance';
  const boundValue = options.bound ?? Number.POSITIVE_INFINITY;
  const boundKey = makeBoundKey(boundValue);
  const weights = getEdgeWeights(graph, metric);
  const n = graph.nodeCount;

  const dist = new Float64Array(n);
  dist.fill(Number.POSITIVE_INFINITY);
  const hops = new Int32Array(n);
  hops.fill(0x7fffffff);
  const prev = new Int32Array(n);
  prev.fill(-1);
  const prevEdge = new Int32Array(n);
  prevEdge.fill(-1);
  const sourceOf = new Int32Array(n);
  sourceOf.fill(-1);
  const complete = new Uint8Array(n);
  const completedVertices: number[] = [];

  const uniqueSources = Array.from(
    new Set(sources.filter((s) => Number.isInteger(s) && s >= 0 && s < n)),
  );

  let relaxations = 0;
  let successfulRelaxations = 0;
  let insertOps = 0;
  let pullOps = 0;

  const heap = new MinBinaryHeap();

  for (let i = 0; i < uniqueSources.length; i++) {
    const s = uniqueSources[i];
    const initDist = options.sourceInitialDistances?.get(s) ?? 0;
    const sKey: BmsspKey = { dist: initDist, hops: 0, vertexId: s };
    if (initDist < dist[s] && compareBmsspKey(sKey, boundKey) < 0) {
      dist[s] = initDist;
      hops[s] = 0;
      prev[s] = -1;
      prevEdge[s] = -1;
      sourceOf[s] = s;
      heap.pushOrDecrease(s, sKey);
      insertOps++;
    }
  }

  while (!heap.isEmpty) {
    if (options.signal?.aborted) {
      throw new DOMException('Dijkstra computation aborted', 'AbortError');
    }
    const popped = heap.popMin()!;
    pullOps++;
    const u = popped.vertexId;
    if (complete[u]) continue;
    complete[u] = 1;
    completedVertices.push(u);

    const start = graph.head[u];
    const end = graph.head[u + 1];
    for (let edgeIdx = start; edgeIdx < end; edgeIdx++) {
      const v = graph.to[edgeIdx];
      relaxations++;
      const candDist = dist[u] + weights[edgeIdx];
      const candHops = hops[u] + 1;
      const candKey: BmsspKey = { dist: candDist, hops: candHops, vertexId: v };
      const curKey: BmsspKey = { dist: dist[v], hops: hops[v], vertexId: v };

      if (compareBmsspKey(candKey, curKey) < 0) {
        dist[v] = candDist;
        hops[v] = candHops;
        prev[v] = u;
        prevEdge[v] = edgeIdx;
        sourceOf[v] = sourceOf[u];
        successfulRelaxations++;
        if (compareBmsspKey(candKey, boundKey) < 0) {
          if (heap.pushOrDecrease(v, candKey)) {
            insertOps++;
          }
        }
      }
    }
  }

  let verticesReached = 0;
  for (let v = 0; v < n; v++) {
    if (Number.isFinite(dist[v])) verticesReached++;
  }

  const metrics: BmsspMetrics = {
    algorithm: 'dijkstra',
    n,
    m: graph.edgeCount,
    sourceCount: uniqueSources.length,
    bound: boundValue,
    metric,
    parameters: computeBmsspParameters(n, options.kOverride, options.tOverride, options.maxLevelOverride),
    executionMs: nowMs() - startTime,
    relaxations,
    successfulRelaxations,
    insertOps,
    batchPrependOps: 0,
    pullOps,
    pivotCalls: 0,
    pivotsSelected: 0,
    baseCaseCalls: 0,
    partialExecutions: 0,
    maxRecursionDepth: 0,
    verticesCompleted: completedVertices.length,
    verticesReached,
  };

  return {
    dist,
    hops,
    prev,
    prevEdge,
    sourceOf,
    complete,
    boundReached: boundValue,
    completedVertices,
    pivotVertices: [],
    metrics,
    trace: [],
  };
}

/**
 * Compares BMSSP distances against the Dijkstra baseline for every vertex
 * strictly below `bound`.
 */
export function verifyBmsspParity(
  bmssp: BmsspResult,
  oracle: BmsspResult,
  bound = Number.POSITIVE_INFINITY,
  tolerance = 1e-7,
): AlgorithmParityReport {
  const n = Math.min(bmssp.dist.length, oracle.dist.length);
  let checkedVertices = 0;
  let mismatchedVertices = 0;
  let maxAbsError = 0;
  let sampleMismatchVertex: number | null = null;

  for (let v = 0; v < n; v++) {
    const oDist = oracle.dist[v];
    if (!(oDist < bound)) continue;
    checkedVertices++;

    const bDist = bmssp.dist[v];
    if (!Number.isFinite(bDist)) {
      mismatchedVertices++;
      maxAbsError = Number.POSITIVE_INFINITY;
      if (sampleMismatchVertex === null) sampleMismatchVertex = v;
      continue;
    }

    const diff = Math.abs(bDist - oDist);
    if (diff > maxAbsError) maxAbsError = diff;
    if (diff > tolerance) {
      mismatchedVertices++;
      if (sampleMismatchVertex === null) sampleMismatchVertex = v;
    }
  }

  return {
    exactMatch: mismatchedVertices === 0,
    checkedVertices,
    mismatchedVertices,
    maxAbsError,
    sampleMismatchVertex,
  };
}
