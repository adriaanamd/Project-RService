import { describe, expect, it } from 'vitest';
import { runBmssp } from './bmssp-solver';
import { runDijkstraBounded, verifyBmsspParity } from './dijkstra-reference';
import { GraphEdgeInput, RoadGraph } from './graph.types';
import { reconstructPath } from './path-reconstruct';
import { buildRoadGraph } from './road-graph.builder';

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function buildRandomDirectedGraph(
  nodeCount: number,
  edgeCount: number,
  seed: number,
  allowZero = false,
): RoadGraph {
  const rand = createRng(seed);
  const nodes = Array.from({ length: nodeCount }, (_, i) => ({
    id: `n${i}`,
    lat: 14.82 + rand() * 0.02,
    lng: 120.30 + rand() * 0.02,
  }));
  const edges: GraphEdgeInput[] = [];
  for (let i = 0; i < edgeCount; i++) {
    const from = Math.floor(rand() * nodeCount);
    const to = Math.floor(rand() * nodeCount);
    if (from === to) continue;
    const weight = allowZero && rand() < 0.2 ? 0 : 1 + Math.floor(rand() * 200);
    edges.push({
      from,
      to,
      distanceMeters: weight,
      durationSeconds: weight * 0.1,
      roadName: `Road ${i % 12}`,
    });
  }
  return buildRoadGraph(nodes, edges);
}

describe('BMSSP differential parity against Dijkstra', () => {
  it('matches Dijkstra exactly across 40 random sparse and dense directed graphs', () => {
    for (let trial = 0; trial < 40; trial++) {
      const n = 12 + (trial % 7) * 18;
      const m = n * (2 + (trial % 4));
      const graph = buildRandomDirectedGraph(n, m, 1000 + trial);
      const source = trial % n;

      const bmssp = runBmssp(graph, [source], { recordTrace: trial === 0 });
      const oracle = runDijkstraBounded(graph, [source]);
      const parity = verifyBmsspParity(bmssp, oracle);
      expect(
        parity.exactMatch,
        `trial=${trial} n=${n} m=${m} src=${source} v=${parity.sampleMismatchVertex} bmssp=${bmssp.dist[parity.sampleMismatchVertex ?? 0]} oracle=${oracle.dist[parity.sampleMismatchVertex ?? 0]}`,
      ).toBe(true);
      expect(parity.mismatchedVertices).toBe(0);
      expect(bmssp.metrics.verticesReached).toBe(oracle.metrics.verticesReached);

      if (trial === 0) {
        expect(bmssp.trace.length).toBeGreaterThan(0);
      }
    }
  });

  it('matches Dijkstra with forced recursion overrides (k=2, t=2, maxLevel=3)', () => {
    const graph = buildRandomDirectedGraph(140, 480, 9999);
    const bmssp = runBmssp(graph, [0, 35, 90], {
      kOverride: 2,
      tOverride: 2,
      maxLevelOverride: 3,
      recordTrace: true,
    });
    const oracle = runDijkstraBounded(graph, [0, 35, 90]);
    const parity = verifyBmsspParity(bmssp, oracle);

    expect(parity.exactMatch).toBe(true);
    expect(bmssp.metrics.maxRecursionDepth).toBeGreaterThanOrEqual(2);
    expect(bmssp.metrics.pivotCalls).toBeGreaterThan(0);
    expect(bmssp.metrics.baseCaseCalls).toBeGreaterThan(0);
    expect(bmssp.pivotVertices.length).toBeGreaterThan(0);
  });

  it('reconstructs valid shortest path whose edge sum matches BMSSP distance', () => {
    const graph = buildRandomDirectedGraph(80, 320, 777);
    const bmssp = runBmssp(graph, [3]);
    const target = 42;
    const path = reconstructPath(graph, bmssp, target);

    if (Number.isFinite(bmssp.dist[target])) {
      expect(path.reachable).toBe(true);
      expect(path.sourceVertex).toBe(3);
      expect(path.distanceMeters).toBeCloseTo(bmssp.dist[target], 6);
      expect(path.nodeIds[0]).toBe(3);
      expect(path.nodeIds[path.nodeIds.length - 1]).toBe(target);
      expect(path.coordinates.length).toBeGreaterThanOrEqual(path.nodeIds.length);
    } else {
      expect(path.reachable).toBe(false);
    }
  });
});
