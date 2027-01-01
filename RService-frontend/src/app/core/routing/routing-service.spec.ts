import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { runBmssp } from './bmssp/bmssp-solver';
import { runDijkstraBounded, verifyBmsspParity } from './bmssp/dijkstra-reference';
import { SpatialGridIndex } from './bmssp/spatial-grid.index';
import { colorForSourceIndex, escapeHtml } from './leaflet-overlay.util';
import { OverpassResponse, parseOverpassToRoadGraph } from './osm/overpass-parser';
import { RoutingPin, RoutingService } from './routing.service';
import { TracePlaybackController } from './trace-playback.controller';

const SAMPLE_REGION: OverpassResponse = {
  elements: [
    { type: 'node', id: 1, lat: 14.8289, lon: 120.3147 },
    { type: 'node', id: 2, lat: 14.8275, lon: 120.3125 },
    { type: 'node', id: 3, lat: 14.8264, lon: 120.3095 },
    { type: 'node', id: 4, lat: 14.8312, lon: 120.3018 },
    { type: 'way', id: 10, nodes: [1, 2, 3], tags: { highway: 'secondary', name: 'Kalayaan Rd' } },
    { type: 'way', id: 11, nodes: [3, 4], tags: { highway: 'primary', name: 'Rizal Hwy' } },
    { type: 'way', id: 12, nodes: [1, 4], tags: { highway: 'tertiary', name: 'Argonaut Hwy' } },
  ],
};

describe('RoutingService, overlay helpers, and trace playback', () => {
  let service: RoutingService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RoutingService);
  });

  it('computes multi-source BMSSP assignments with exact Dijkstra parity', async () => {
    const graph = parseOverpassToRoadGraph(SAMPLE_REGION, { regionLabel: 'RSHS III Demo' });
    const network = {
      graph,
      spatialIndex: new SpatialGridIndex(graph),
      cacheHit: true,
      usedFallbackSnapshot: true,
      backendSource: 'bundled-snapshot' as const,
    };

    const sources: RoutingPin[] = [
      { id: 'drv-1', label: 'Shuttle A', lat: 14.8289, lng: 120.3147, kind: 'source' },
      { id: 'drv-2', label: 'Shuttle B', lat: 14.8312, lng: 120.3018, kind: 'source' },
    ];
    const targets: RoutingPin[] = [
      { id: 'stu-1', label: 'John King', lat: 14.8264, lng: 120.3095, kind: 'target' },
    ];

    const res = await service.computeMultiSourceRoutes(network, sources, targets, {
      metric: 'distance',
      bound: null,
      useConstantDegree: false,
      recordTrace: true,
      compareWithDijkstra: true,
    });

    expect(res.executionEngine).toBe('local-fallback');
    expect(res.parity?.exactMatch).toBe(true);
    expect(res.assignments[0].path.reachable).toBe(true);
    expect(res.assignments[0].assignedSource?.id).toBe('drv-1');
    expect(res.trace.length).toBeGreaterThan(0);

    const rawBmssp = runBmssp(graph, [res.snappedSources[0].vertexId]);
    const rawDijkstra = runDijkstraBounded(graph, [res.snappedSources[0].vertexId]);
    expect(verifyBmsspParity(rawBmssp, rawDijkstra).exactMatch).toBe(true);
  });

  it('steps through BMSSP trace events cleanly with TracePlaybackController', () => {
    const ctrl = new TracePlaybackController();
    ctrl.load([
      { step: 0, type: 'find_pivots', level: 1, bound: Infinity, vertices: [0, 1], pivots: [0] },
      { step: 1, type: 'pull', level: 1, bound: 200, vertices: [0] },
      { step: 2, type: 'complete', level: 1, bound: Infinity, vertices: [0, 1] },
    ]);

    expect(ctrl.totalSteps()).toBe(3);
    expect(ctrl.currentIndex()).toBe(0);
    expect(ctrl.currentEvent()?.type).toBe('find_pivots');

    ctrl.stepForward();
    expect(ctrl.currentEvent()?.type).toBe('pull');
    expect(ctrl.progressPct()).toBe(67);

    ctrl.stepBack();
    expect(ctrl.currentIndex()).toBe(0);

    ctrl.seek(2);
    expect(ctrl.currentEvent()?.type).toBe('complete');

    ctrl.reset();
    expect(ctrl.currentIndex()).toBe(0);
    ctrl.destroy();
  });

  it('escapes HTML labels and rotates Voronoi palette safely', () => {
    expect(escapeHtml('<script>"test"</script>')).toBe('&lt;script&gt;&quot;test&quot;&lt;/script&gt;');
    expect(colorForSourceIndex(0)).toBe(colorForSourceIndex(8));
    expect(colorForSourceIndex(-1)).toMatch(/^#/);
  });
});
