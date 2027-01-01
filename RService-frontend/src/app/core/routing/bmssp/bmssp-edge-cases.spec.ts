import { describe, expect, it } from 'vitest';
import { computeDegreeStats, buildRoadGraph } from './road-graph.builder';
import { runBmssp } from './bmssp-solver';
import { projectConstantDegreeDistances, toConstantDegreeGraph } from './constant-degree';
import { runDijkstraBounded, verifyBmsspParity } from './dijkstra-reference';
import { summarizeVoronoiPartition } from './path-reconstruct';

describe('BMSSP edge cases, multi-source bounds, and constant-degree transform', () => {
  it('enforces upper distance bound B accurately in multi-source mode', () => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({
      lat: 14.82 + i * 0.001,
      lng: 120.31,
    }));
    const edges = [];
    for (let i = 0; i < 9; i++) {
      edges.push({ from: i, to: i + 1, distanceMeters: 100, durationSeconds: 10 });
      edges.push({ from: i + 1, to: i, distanceMeters: 100, durationSeconds: 10 });
    }
    const graph = buildRoadGraph(nodes, edges);
    const bound = 250;

    const bmssp = runBmssp(graph, [0, 9], { bound });
    const oracle = runDijkstraBounded(graph, [0, 9], { bound });
    const parity = verifyBmsspParity(bmssp, oracle, bound);

    expect(parity.exactMatch).toBe(true);
    expect(bmssp.sourceOf[1]).toBe(0);
    expect(bmssp.sourceOf[2]).toBe(0);
    expect(bmssp.sourceOf[7]).toBe(9);
    expect(bmssp.sourceOf[8]).toBe(9);

    const voronoi = summarizeVoronoiPartition(graph, bmssp, bound);
    expect(voronoi.length).toBe(2);
    expect(voronoi.reduce((sum, v) => sum + v.nodeCount, 0)).toBe(6);
  });

  it('handles zero-weight cycles and equal-length diamond paths without looping', () => {
    const graph = buildRoadGraph(
      [
        { lat: 0, lng: 0 },
        { lat: 0, lng: 1 },
        { lat: 0, lng: 2 },
        { lat: 0, lng: 3 },
        { lat: 0, lng: 4 },
      ],
      [
        { from: 0, to: 1, distanceMeters: 0 },
        { from: 1, to: 2, distanceMeters: 0 },
        { from: 2, to: 1, distanceMeters: 0 }, // zero-weight cycle
        { from: 0, to: 3, distanceMeters: 10 },
        { from: 1, to: 3, distanceMeters: 10 },
        { from: 2, to: 3, distanceMeters: 10 },
        { from: 3, to: 4, distanceMeters: 5 },
      ],
    );

    const bmssp = runBmssp(graph, [0], { kOverride: 1, tOverride: 1, maxLevelOverride: 2 });
    const oracle = runDijkstraBounded(graph, [0]);
    expect(verifyBmsspParity(bmssp, oracle).exactMatch).toBe(true);
    expect(bmssp.dist[4]).toBe(15);
  });

  it('supports duration metric and weighted source initial offsets', () => {
    const graph = buildRoadGraph(
      [
        { lat: 14.82, lng: 120.30 },
        { lat: 14.82, lng: 120.31 },
        { lat: 14.82, lng: 120.32 },
      ],
      [
        { from: 0, to: 1, distanceMeters: 1000, durationSeconds: 20 },
        { from: 2, to: 1, distanceMeters: 400, durationSeconds: 80 },
      ],
    );

    const byDist = runBmssp(graph, [0, 2], { metric: 'distance' });
    expect(byDist.sourceOf[1]).toBe(2);

    const byDur = runBmssp(graph, [0, 2], { metric: 'duration' });
    expect(byDur.sourceOf[1]).toBe(0);

    const offsetMap = new Map<number, number>([[0, 100]]);
    const offsetRun = runBmssp(graph, [0, 2], {
      metric: 'duration',
      sourceInitialDistances: offsetMap,
    });
    expect(offsetRun.sourceOf[1]).toBe(2);
    expect(offsetRun.dist[1]).toBe(80);
  });

  it('transforms high-degree graphs to max degree <= 2 while preserving exact distances', () => {
    const nodes = Array.from({ length: 12 }, (_, i) => ({ lat: 14.8 + i * 0.001, lng: 120.3 }));
    const edges = [];
    // Vertex 0 has out-degree 11; vertex 11 has in-degree 11.
    for (let i = 1; i < 12; i++) {
      edges.push({ from: 0, to: i, distanceMeters: i * 17 });
      if (i < 11) {
        edges.push({ from: i, to: 11, distanceMeters: (12 - i) * 13 });
      }
    }
    const original = buildRoadGraph(nodes, edges);
    const transform = toConstantDegreeGraph(original);
    const stats = computeDegreeStats(transform.graph);
    expect(stats.maxOutDegree).toBeLessThanOrEqual(2);

    const origOracle = runDijkstraBounded(original, [0]);
    const txRes = runBmssp(transform.graph, [transform.originalToEntry[0]]);
    const projected = projectConstantDegreeDistances(transform, txRes);

    for (let u = 0; u < original.nodeCount; u++) {
      expect(projected[u]).toBeCloseTo(origOracle.dist[u], 6);
    }
  });

  it('handles empty graphs and empty source lists gracefully', () => {
    const empty = buildRoadGraph([], []);
    const res = runBmssp(empty, [0]);
    expect(res.metrics.verticesReached).toBe(0);
    expect(res.completedVertices).toEqual([]);
  });
});
