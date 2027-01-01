import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runBmssp } from './bmssp/bmssp-solver';
import { runDijkstraBounded, verifyBmsspParity } from './bmssp/dijkstra-reference';
import { reconstructPath, summarizeVoronoiPartition } from './bmssp/path-reconstruct';
import { SpatialGridIndex } from './bmssp/spatial-grid.index';
import { OverpassResponse, parseOverpassToRoadGraph } from './osm/overpass-parser';

describe('Real OpenStreetMap RSHS III Olongapo road network BMSSP parity', () => {
  it('achieves 100% exact parity with Dijkstra on the bundled real OSM snapshot', () => {
    const rawPath = resolve('public/assets/routing/rshs3-olongapo-osm.json');
    const payload = JSON.parse(readFileSync(rawPath, 'utf8')) as OverpassResponse;
    const graph = parseOverpassToRoadGraph(payload, {
      regionLabel: 'RSHS III · Olongapo (Real OSM)',
      source: 'snapshot',
    });

    expect(graph.nodeCount).toBeGreaterThan(200);
    expect(graph.edgeCount).toBeGreaterThan(300);

    const index = new SpatialGridIndex(graph);
    const campus = index.findNearest(14.8289, 120.3147)!.vertexId;
    const student1 = index.findNearest(14.8264, 120.3095)!.vertexId;
    const student2 = index.findNearest(14.8312, 120.3018)!.vertexId;

    // Multi-source BMSSP from 2 active shuttles across the real Olongapo/Subic Bay network.
    const bmssp = runBmssp(graph, [campus, student2], { recordTrace: true, maxTraceEvents: 250 });
    const oracle = runDijkstraBounded(graph, [campus, student2]);
    const parity = verifyBmsspParity(bmssp, oracle);

    expect(parity.exactMatch).toBe(true);
    expect(parity.mismatchedVertices).toBe(0);
    expect(bmssp.metrics.pivotCalls).toBeGreaterThan(0);

    const path = reconstructPath(graph, bmssp, student1);
    expect(path.reachable).toBe(true);
    expect(path.distanceMeters).toBeCloseTo(bmssp.dist[student1], 6);

    const voronoi = summarizeVoronoiPartition(graph, bmssp);
    expect(voronoi.length).toBeGreaterThanOrEqual(1);

    // Bounded BMSSP check (1500m cutoff).
    const boundedBmssp = runBmssp(graph, [campus], { bound: 1500 });
    const boundedOracle = runDijkstraBounded(graph, [campus], { bound: 1500 });
    expect(verifyBmsspParity(boundedBmssp, boundedOracle, 1500).exactMatch).toBe(true);
  });
});
