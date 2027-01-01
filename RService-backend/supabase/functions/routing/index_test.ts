import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { runBmssp } from './bmssp/bmssp-solver.ts';
import { runDijkstraBounded, verifyBmsspParity } from './bmssp/dijkstra-reference.ts';
import { SpatialGridIndex } from './bmssp/spatial-grid.index.ts';
import { isValidBbox, solveBmsspOnGraph } from './index.ts';
import { parseOverpassToRoadGraph, type OverpassResponse } from './osm/overpass-parser.ts';

const SAMPLE_OSM: OverpassResponse = {
  elements: [
    { type: 'node', id: 10, lat: 14.8289, lon: 120.3147 },
    { type: 'node', id: 11, lat: 14.8295, lon: 120.3155 },
    { type: 'node', id: 12, lat: 14.8304, lon: 120.3168 },
    { type: 'node', id: 13, lat: 14.8275, lon: 120.3125 },
    {
      type: 'way',
      id: 201,
      nodes: [10, 11, 12],
      tags: { highway: 'secondary', name: 'Kalayaan Avenue', maxspeed: '40' },
    },
    {
      type: 'way',
      id: 202,
      nodes: [13, 10],
      tags: { highway: 'primary', name: 'Rizal Highway', maxspeed: '50' },
    },
    {
      type: 'way',
      id: 203,
      nodes: [13, 12],
      tags: { highway: 'tertiary', name: 'Argonaut Highway', oneway: 'yes' },
    },
  ],
};

Deno.test('isValidBbox validates WGS84 bounding box ordering', () => {
  assertEquals(isValidBbox({ south: 14.82, west: 120.3, north: 14.84, east: 120.32 }), true);
  assertEquals(isValidBbox({ south: 14.84, west: 120.3, north: 14.82, east: 120.32 }), false);
  assertEquals(isValidBbox(undefined), false);
});

Deno.test('routing Edge Function BMSSP matches Dijkstra on OSM road graph', () => {
  const graph = parseOverpassToRoadGraph(SAMPLE_OSM, {
    regionLabel: 'RSHS III Test',
  });
  const index = new SpatialGridIndex(graph);

  const solved = solveBmsspOnGraph(graph, index, {
    regionLabel: 'RSHS III Test',
    sources: [{ lat: 14.8289, lng: 120.3147 }],
    targets: [{ lat: 14.8304, lng: 120.3168 }],
    metric: 'distance',
    recordTrace: true,
  });

  assertEquals(solved.paths.length, 1);
  assert(solved.paths[0].reachable);
  assert(solved.paths[0].distanceMeters > 0);
  assertEquals(solved.paths[0].steps[0].roadName, 'Kalayaan Avenue');

  const bmssp = runBmssp(graph, [0]);
  const oracle = runDijkstraBounded(graph, [0]);
  const parity = verifyBmsspParity(bmssp, oracle);
  assertEquals(parity.exactMatch, true);
});
