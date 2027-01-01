import { BmsspExecutionContext } from './bmssp-context.ts';
import { BmsspKey, compareBmsspKey } from './bmssp.types.ts';

export interface FindPivotsResult {
  readonly pivots: number[];
  readonly workingSet: Set<number>;
}

/**
 * Algorithm 1: FindPivots(B, S) from Duan et al. (2025).
 *
 * Performs up to `k` bounded Bellman-Ford relaxation steps starting from S.
 * If the explored working set W exceeds `k * |S|`, returns all of S as pivots
 * (early exit). Otherwise builds the tight-edge shortest-path forest rooted at
 * S inside W and selects only roots whose subtree size is at least `k`, keeping
 * |P| <= |W| / k.
 */
export function findPivots(
  ctx: BmsspExecutionContext,
  bound: BmsspKey,
  sources: readonly number[],
  level: number,
): FindPivotsResult {
  ctx.metrics.pivotCalls++;
  const { k } = ctx.parameters;
  const graph = ctx.graph;

  const workingSet = new Set<number>();
  let frontier = new Set<number>();
  for (let i = 0; i < sources.length; i++) {
    workingSet.add(sources[i]);
    frontier.add(sources[i]);
  }

  const workThreshold = k * sources.length;
  let earlyExit = false;

  for (let step = 1; step <= k; step++) {
    ctx.checkAborted();
    const nextFrontier = new Set<number>();

    for (const u of frontier) {
      const start = graph.head[u];
      const end = graph.head[u + 1];
      for (let edgeIdx = start; edgeIdx < end; edgeIdx++) {
        const outcome = ctx.relaxEdge(u, edgeIdx);
        const v = graph.to[edgeIdx];
        if (outcome.improved || outcome.isTreeEdge) {
          if (compareBmsspKey(outcome.key, bound) < 0) {
            if (!workingSet.has(v)) {
              workingSet.add(v);
              nextFrontier.add(v);
            } else if (outcome.improved) {
              nextFrontier.add(v);
            }
          }
        }
      }
    }

    if (workingSet.size > workThreshold) {
      earlyExit = true;
      break;
    }

    frontier = nextFrontier;
    if (frontier.size === 0) break;
  }

  if (earlyExit) {
    const pivots = [...sources];
    for (let i = 0; i < pivots.length; i++) {
      ctx.pivotSet.add(pivots[i]);
    }
    ctx.metrics.pivotsSelected += pivots.length;
    ctx.emitTrace('find_pivots', level, bound.dist, Array.from(workingSet), { pivots });
    return { pivots, workingSet };
  }

  // Construct the directed forest F = {(u, v) : u, v in W and prev[v] === u}.
  const children = new Map<number, number[]>();
  const sourceSet = new Set<number>(sources);

  for (const v of workingSet) {
    if (sourceSet.has(v)) continue;
    const parent = ctx.prev[v];
    if (parent !== -1 && workingSet.has(parent)) {
      let list = children.get(parent);
      if (!list) {
        list = [];
        children.set(parent, list);
      }
      list.push(v);
    }
  }

  // Iterative subtree size count to prevent call-stack overflow on deep road chains.
  const pivots: number[] = [];
  for (let i = 0; i < sources.length; i++) {
    const root = sources[i];
    let size = 0;
    const stack = [root];
    const visited = new Set<number>([root]);

    while (stack.length > 0) {
      const curr = stack.pop()!;
      size++;
      const ch = children.get(curr);
      if (!ch) continue;
      for (let j = 0; j < ch.length; j++) {
        const next = ch[j];
        if (!visited.has(next)) {
          visited.add(next);
          stack.push(next);
        }
      }
    }

    if (size >= k) {
      pivots.push(root);
      ctx.pivotSet.add(root);
    }
  }

  ctx.metrics.pivotsSelected += pivots.length;
  ctx.emitTrace('find_pivots', level, bound.dist, Array.from(workingSet), { pivots });
  return { pivots, workingSet };
}
