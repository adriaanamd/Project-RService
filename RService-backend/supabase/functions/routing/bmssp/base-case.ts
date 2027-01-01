import { BmsspExecutionContext } from './bmssp-context.ts';
import { BmsspKey, compareBmsspKey } from './bmssp.types.ts';
import { MinBinaryHeap } from './min-heap.ts';

export interface BmsspSubResult {
  readonly bound: BmsspKey;
  readonly completed: Set<number>;
}

/**
 * Algorithm 2: BaseCase(B, S) from Duan et al. (2025).
 *
 * Runs a localized bounded Dijkstra search from `S` (normally singleton `{x}`
 * when called from BMSSP level 1) until either the heap empties or `|S| + k`
 * vertices have been extracted.
 */
export function baseCase(
  ctx: BmsspExecutionContext,
  bound: BmsspKey,
  sources: readonly number[],
  level: number,
): BmsspSubResult {
  ctx.metrics.baseCaseCalls++;
  ctx.checkAborted();

  if (sources.length === 0) {
    return { bound, completed: new Set<number>() };
  }

  const { k } = ctx.parameters;
  const graph = ctx.graph;
  const visited = new Set<number>();
  const heap = new MinBinaryHeap();

  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    const sKey = ctx.keyOf(s);
    if (compareBmsspKey(sKey, bound) < 0) {
      visited.add(s);
      heap.pushOrDecrease(s, sKey);
    }
  }

  const limit = sources.length + k;

  while (!heap.isEmpty && visited.size < limit) {
    const entry = heap.popMin()!;
    const u = entry.vertexId;
    if (compareBmsspKey(entry.key, ctx.keyOf(u)) > 0) {
      continue;
    }

    visited.add(u);
    const start = graph.head[u];
    const end = graph.head[u + 1];

    for (let edgeIdx = start; edgeIdx < end; edgeIdx++) {
      const outcome = ctx.relaxEdge(u, edgeIdx);
      const v = graph.to[edgeIdx];
      if ((outcome.improved || outcome.isTreeEdge) && compareBmsspKey(outcome.key, bound) < 0) {
        heap.pushOrDecrease(v, outcome.key);
      }
    }
  }

  if (visited.size <= sources.length + k - 1) {
    ctx.emitTrace('base_case', level, bound.dist, Array.from(visited));
    return { bound, completed: visited };
  }

  // Exceeded threshold: return the maximum discovered key as B' and exclude it.
  let maxKey: BmsspKey | null = null;
  for (const v of visited) {
    const vKey = ctx.keyOf(v);
    if (!maxKey || compareBmsspKey(vKey, maxKey) > 0) {
      maxKey = vKey;
    }
  }

  const finalBound = maxKey ?? bound;
  const completed = new Set<number>();
  for (const v of visited) {
    if (compareBmsspKey(ctx.keyOf(v), finalBound) < 0) {
      completed.add(v);
    }
  }

  ctx.emitTrace('base_case', level, finalBound.dist, Array.from(completed));
  return { bound: finalBound, completed };
}
