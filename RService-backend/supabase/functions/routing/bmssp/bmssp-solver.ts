import { baseCase, BmsspSubResult } from './base-case.ts';
import { BmsspExecutionContext } from './bmssp-context.ts';
import {
  BmsspKey,
  BmsspMetrics,
  BmsspOptions,
  BmsspResult,
  compareBmsspKey,
  computeBmsspParameters,
  INF_KEY,
  makeBoundKey,
} from './bmssp.types.ts';
import { findPivots } from './find-pivots.ts';
import { RoadGraph } from './graph.types.ts';
import { PartialSortQueue } from './partial-sort-queue.ts';

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function safePow2(exponent: number, cap: number): number {
  if (exponent <= 0) return 1;
  if (exponent >= 30) return cap;
  return Math.min(cap, 2 ** exponent);
}

/**
 * Algorithm 3: Bounded Multi-Source Shortest Path (BMSSP) from Duan et al. (2025),
 * "Breaking the Sorting Barrier for Directed Single-Source Shortest Paths".
 *
 * Computes exact shortest paths on directed graphs with non-negative edge weights
 * from one or more source vertices `sources`, optionally bounded by distance/duration `bound`.
 */
export function runBmssp(
  graph: RoadGraph,
  sources: readonly number[],
  options: BmsspOptions = {},
): BmsspResult {
  const startTime = nowMs();
  const metric = options.metric ?? 'distance';
  const boundValue = options.bound ?? Number.POSITIVE_INFINITY;
  const boundKey = makeBoundKey(boundValue);

  const uniqueSources = Array.from(
    new Set(sources.filter((s) => Number.isInteger(s) && s >= 0 && s < graph.nodeCount)),
  );

  const parameters = computeBmsspParameters(
    graph.nodeCount,
    options.kOverride,
    options.tOverride,
    options.maxLevelOverride,
  );

  const ctx = new BmsspExecutionContext(graph, parameters, metric, boundValue, {
    recordTrace: options.recordTrace,
    maxTraceEvents: options.maxTraceEvents,
    signal: options.signal,
  });

  if (graph.nodeCount === 0 || uniqueSources.length === 0) {
    return buildResult(ctx, boundValue, [], nowMs() - startTime, uniqueSources.length);
  }

  for (let i = 0; i < uniqueSources.length; i++) {
    const s = uniqueSources[i];
    const initDist = options.sourceInitialDistances?.get(s) ?? 0;
    if (initDist < ctx.dist[s]) {
      ctx.dist[s] = initDist;
      ctx.hops[s] = 0;
      ctx.prev[s] = -1;
      ctx.prevEdge[s] = -1;
      ctx.sourceOf[s] = s;
    }
  }

  const sub = bmsspRecurse(ctx, parameters.maxLevel, boundKey, uniqueSources, 0);
  const completedVertices = Array.from(sub.completed);
  for (let i = 0; i < completedVertices.length; i++) {
    ctx.complete[completedVertices[i]] = 1;
  }
  ctx.metrics.verticesCompleted = completedVertices.length;

  return buildResult(
    ctx,
    sub.bound.dist,
    completedVertices,
    nowMs() - startTime,
    uniqueSources.length,
  );
}

function bmsspRecurse(
  ctx: BmsspExecutionContext,
  level: number,
  bound: BmsspKey,
  sources: readonly number[],
  depth: number,
): BmsspSubResult {
  ctx.checkAborted();
  if (depth > ctx.metrics.maxRecursionDepth) {
    ctx.metrics.maxRecursionDepth = depth;
  }

  if (level <= 0 || sources.length === 0) {
    return baseCase(ctx, bound, sources, level);
  }

  const { k, t } = ctx.parameters;
  const graph = ctx.graph;
  const { pivots, workingSet } = findPivots(ctx, bound, sources, level);

  const blockCap = safePow2((level - 1) * t, Math.max(1, graph.nodeCount));
  const workLimit = Math.max(k, k * safePow2(level * t, Math.max(1, graph.nodeCount * 2)));

  const queue = new PartialSortQueue(blockCap, bound);
  let minPivotKey: BmsspKey = bound;

  for (let i = 0; i < pivots.length; i++) {
    const x = pivots[i];
    const xKey = ctx.keyOf(x);
    if (compareBmsspKey(xKey, bound) < 0) {
      queue.insert(x, xKey);
      ctx.metrics.insertOps++;
      if (compareBmsspKey(xKey, minPivotKey) < 0) {
        minPivotKey = xKey;
      }
    }
  }

  const completed = new Set<number>();
  let lastBiPrime: BmsspKey = pivots.length > 0 ? minPivotKey : bound;

  while (completed.size < workLimit && !queue.isEmpty) {
    ctx.checkAborted();
    const { bound: bi, vertices: si } = queue.pull();
    ctx.metrics.pullOps++;
    if (si.length === 0) break;

    ctx.emitTrace('pull', level, bi.dist, si);

    const sub = bmsspRecurse(ctx, level - 1, bi, si, depth + 1);
    const biPrime = sub.bound;
    lastBiPrime = biPrime;

    const batchItems: Array<[number, BmsspKey]> = [];

    for (const u of sub.completed) {
      completed.add(u);
      ctx.complete[u] = 1;
    }

    // Relax outgoing edges of all newly completed vertices in Ui.
    for (const u of sub.completed) {
      const start = graph.head[u];
      const end = graph.head[u + 1];
      for (let edgeIdx = start; edgeIdx < end; edgeIdx++) {
        const outcome = ctx.relaxEdge(u, edgeIdx);
        const v = graph.to[edgeIdx];
        if (!outcome.improved && !(outcome.isTreeEdge && ctx.complete[v] === 0)) {
          continue;
        }
        if (compareBmsspKey(outcome.key, bi) >= 0 && compareBmsspKey(outcome.key, bound) < 0) {
          queue.insert(v, outcome.key);
          ctx.metrics.insertOps++;
        } else if (
          compareBmsspKey(outcome.key, biPrime) >= 0 &&
          compareBmsspKey(outcome.key, bi) < 0
        ) {
          batchItems.push([v, outcome.key]);
        }
      }
    }

    // Re-insert pulled seeds Si that remain in [BiPrime, Bi) for later iterations.
    for (let i = 0; i < si.length; i++) {
      const x = si[i];
      const xKey = ctx.keyOf(x);
      if (compareBmsspKey(xKey, biPrime) >= 0 && compareBmsspKey(xKey, bi) < 0) {
        batchItems.push([x, xKey]);
      }
    }

    if (batchItems.length > 0) {
      queue.batchPrepend(batchItems);
      ctx.metrics.batchPrependOps++;
      ctx.emitTrace(
        'batch_prepend',
        level,
        bi.dist,
        batchItems.map(([v]) => v),
      );
    }
  }

  let finalBound: BmsspKey;
  if (queue.isEmpty) {
    finalBound = bound;
  } else {
    finalBound = compareBmsspKey(lastBiPrime, bound) < 0 ? lastBiPrime : bound;
    ctx.metrics.partialExecutions++;
  }

  // Include all working-set vertices whose finalized key is strictly below finalBound.
  for (const x of workingSet) {
    if (compareBmsspKey(ctx.keyOf(x), finalBound) < 0) {
      completed.add(x);
      ctx.complete[x] = 1;
    }
  }

  ctx.emitTrace(
    'complete',
    level,
    compareBmsspKey(finalBound, INF_KEY) === 0 ? Number.POSITIVE_INFINITY : finalBound.dist,
    Array.from(completed),
  );

  return { bound: finalBound, completed };
}

function buildResult(
  ctx: BmsspExecutionContext,
  boundReached: number,
  completedVertices: number[],
  executionMs: number,
  sourceCount: number,
): BmsspResult {
  let verticesReached = 0;
  for (let v = 0; v < ctx.graph.nodeCount; v++) {
    if (Number.isFinite(ctx.dist[v])) verticesReached++;
  }

  const metrics: BmsspMetrics = {
    algorithm: 'bmssp',
    n: ctx.graph.nodeCount,
    m: ctx.graph.edgeCount,
    sourceCount,
    bound: ctx.topBound,
    metric: ctx.metric,
    parameters: ctx.parameters,
    executionMs,
    relaxations: ctx.metrics.relaxations,
    successfulRelaxations: ctx.metrics.successfulRelaxations,
    insertOps: ctx.metrics.insertOps,
    batchPrependOps: ctx.metrics.batchPrependOps,
    pullOps: ctx.metrics.pullOps,
    pivotCalls: ctx.metrics.pivotCalls,
    pivotsSelected: ctx.metrics.pivotsSelected,
    baseCaseCalls: ctx.metrics.baseCaseCalls,
    partialExecutions: ctx.metrics.partialExecutions,
    maxRecursionDepth: ctx.metrics.maxRecursionDepth,
    verticesCompleted: completedVertices.length,
    verticesReached,
  };

  return {
    dist: ctx.dist,
    hops: ctx.hops,
    prev: ctx.prev,
    prevEdge: ctx.prevEdge,
    sourceOf: ctx.sourceOf,
    complete: ctx.complete,
    boundReached,
    completedVertices,
    pivotVertices: Array.from(ctx.pivotSet),
    metrics,
    trace: ctx.trace,
  };
}
