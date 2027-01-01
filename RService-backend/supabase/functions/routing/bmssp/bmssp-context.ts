import {
  BmsspKey,
  BmsspParameters,
  BmsspTraceEvent,
  BmsspTraceEventType,
  compareBmsspKey,
  CostMetric,
} from './bmssp.types.ts';
import { getEdgeWeights, RoadGraph } from './graph.types.ts';

export interface RelaxOutcome {
  readonly improved: boolean;
  readonly isTreeEdge: boolean;
  readonly key: BmsspKey;
}

export interface MutableBmsspMetrics {
  relaxations: number;
  successfulRelaxations: number;
  insertOps: number;
  batchPrependOps: number;
  pullOps: number;
  pivotCalls: number;
  pivotsSelected: number;
  baseCaseCalls: number;
  partialExecutions: number;
  maxRecursionDepth: number;
  verticesCompleted: number;
}

/**
 * Shared execution state for a single BMSSP run across recursive calls.
 */
export class BmsspExecutionContext {
  readonly dist: Float64Array;
  readonly hops: Int32Array;
  readonly prev: Int32Array;
  readonly prevEdge: Int32Array;
  readonly sourceOf: Int32Array;
  readonly complete: Uint8Array;
  readonly weights: Float64Array;
  readonly pivotSet = new Set<number>();
  readonly trace: BmsspTraceEvent[] = [];
  readonly metrics: MutableBmsspMetrics = {
    relaxations: 0,
    successfulRelaxations: 0,
    insertOps: 0,
    batchPrependOps: 0,
    pullOps: 0,
    pivotCalls: 0,
    pivotsSelected: 0,
    baseCaseCalls: 0,
    partialExecutions: 0,
    maxRecursionDepth: 0,
    verticesCompleted: 0,
  };

  private readonly recordTrace: boolean;
  private readonly maxTraceEvents: number;
  private readonly signal?: AbortSignal;

  constructor(
    readonly graph: RoadGraph,
    readonly parameters: BmsspParameters,
    readonly metric: CostMetric,
    readonly topBound: number,
    options: { recordTrace?: boolean; maxTraceEvents?: number; signal?: AbortSignal },
  ) {
    const n = graph.nodeCount;
    this.dist = new Float64Array(n);
    this.dist.fill(Number.POSITIVE_INFINITY);
    this.hops = new Int32Array(n);
    this.hops.fill(0x7fffffff);
    this.prev = new Int32Array(n);
    this.prev.fill(-1);
    this.prevEdge = new Int32Array(n);
    this.prevEdge.fill(-1);
    this.sourceOf = new Int32Array(n);
    this.sourceOf.fill(-1);
    this.complete = new Uint8Array(n);
    this.weights = getEdgeWeights(graph, metric);
    this.recordTrace = options.recordTrace ?? false;
    this.maxTraceEvents = options.maxTraceEvents ?? 2000;
    this.signal = options.signal;
  }

  checkAborted(): void {
    if (this.signal?.aborted) {
      throw new DOMException('BMSSP computation aborted', 'AbortError');
    }
  }

  keyOf(vertexId: number): BmsspKey {
    return {
      dist: this.dist[vertexId],
      hops: this.hops[vertexId],
      vertexId,
    };
  }

  /**
   * Relaxes directed edge `edgeIdx: u -> v` with weight `w` using strict
   * total-order comparison on `(dist, hops, vertexId)`.
   */
  relaxEdge(u: number, edgeIdx: number): RelaxOutcome {
    const v = this.graph.to[edgeIdx];
    const w = this.weights[edgeIdx];
    this.metrics.relaxations++;

    const candDist = this.dist[u] + w;
    const candHops = this.hops[u] + 1;
    const candKey: BmsspKey = { dist: candDist, hops: candHops, vertexId: v };
    const curKey = this.keyOf(v);

    if (compareBmsspKey(candKey, curKey) < 0) {
      this.dist[v] = candDist;
      this.hops[v] = candHops;
      this.prev[v] = u;
      this.prevEdge[v] = edgeIdx;
      this.sourceOf[v] = this.sourceOf[u];
      this.metrics.successfulRelaxations++;
      return { improved: true, isTreeEdge: true, key: candKey };
    }

    const isTreeEdge =
      this.prev[v] === u && candDist === this.dist[v] && candHops === this.hops[v];
    return { improved: false, isTreeEdge, key: curKey };
  }

  emitTrace(
    type: BmsspTraceEventType,
    level: number,
    bound: number,
    vertices: readonly number[],
    extras?: { pivots?: readonly number[]; fromVertex?: number; toVertex?: number },
  ): void {
    if (!this.recordTrace || this.trace.length >= this.maxTraceEvents) return;
    this.trace.push({
      step: this.trace.length,
      type,
      level,
      bound,
      vertices,
      pivots: extras?.pivots,
      fromVertex: extras?.fromVertex,
      toVertex: extras?.toVertex,
    });
  }
}
