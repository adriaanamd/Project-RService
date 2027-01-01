import { describe, expect, it } from 'vitest';
import { runBmssp } from '../bmssp/bmssp-solver';
import { runDijkstraBounded, verifyBmsspParity } from '../bmssp/dijkstra-reference';
import { analyzeWeakConnectivity, extractLargestComponent } from './connectivity';
import { isDriveableWay, parseMaxSpeedKph, parseOnewayMode, resolveRoadName } from './osm-tags';
import { OverpassResponse, parseOverpassToRoadGraph } from './overpass-parser';
import { bboxCacheKey, buildOverpassRoadQuery } from './overpass-query';
import { RoadGraphCache } from './road-graph-cache';
import { DEFAULT_WORLD_REGION, WORLD_REGION_PRESETS } from './world-regions';

const SAMPLE_OSM: OverpassResponse = {
  elements: [
    { type: 'node', id: 1, lat: 14.8289, lon: 120.3147 },
    { type: 'node', id: 2, lat: 14.8295, lon: 120.3155 },
    { type: 'node', id: 3, lat: 14.8301, lon: 120.3164 },
    { type: 'node', id: 4, lat: 14.8308, lon: 120.315 },
    { type: 'node', id: 5, lat: 14.836, lon: 120.324 },
    { type: 'node', id: 6, lat: 14.8365, lon: 120.3245 },
    {
      type: 'way',
      id: 100,
      nodes: [1, 2, 3],
      tags: { highway: 'secondary', name: 'Kalayaan Avenue', maxspeed: '40' },
    },
    {
      type: 'way',
      id: 101,
      nodes: [3, 4],
      tags: { highway: 'tertiary', name: 'Rizal Highway', oneway: 'yes', maxspeed: '30 mph' },
    },
    {
      type: 'way',
      id: 102,
      nodes: [4, 1],
      tags: { highway: 'residential', oneway: '-1' },
    },
    {
      type: 'way',
      id: 103,
      nodes: [5, 6],
      tags: { highway: 'service', name: 'Disconnected stub' },
    },
    {
      type: 'way',
      id: 104,
      nodes: [1, 4],
      tags: { highway: 'footway' }, // Must be ignored
    },
    {
      type: 'way',
      id: 105,
      nodes: [1, 3],
      tags: { highway: 'service', access: 'private' }, // Must be ignored
    },
  ],
};

describe('OSM road network parser and cache', () => {
  it('classifies highway driveability, oneway direction, and speed limits', () => {
    expect(isDriveableWay({ highway: 'primary' })).toBe(true);
    expect(isDriveableWay({ highway: 'footway' })).toBe(false);
    expect(isDriveableWay({ highway: 'service', access: 'private' })).toBe(false);
    expect(parseOnewayMode({ highway: 'residential' })).toBe('both');
    expect(parseOnewayMode({ highway: 'motorway' })).toBe('forward');
    expect(parseOnewayMode({ highway: 'primary', junction: 'roundabout' })).toBe('forward');
    expect(parseOnewayMode({ highway: 'secondary', oneway: '-1' })).toBe('reverse');
    expect(parseMaxSpeedKph({ highway: 'primary', maxspeed: '30 mph' })).toBeCloseTo(48.28, 1);
    expect(parseMaxSpeedKph({ highway: 'residential', maxspeed: '25 km/h' })).toBe(25);
    expect(resolveRoadName({ ref: 'N3', highway: 'primary' })).toBe('N3');
  });

  it('clamps Overpass bounding boxes and generates stable cache keys', () => {
    const { query, bbox } = buildOverpassRoadQuery(
      { south: 14.0, west: 120.0, north: 15.0, east: 121.0 },
      { maxSpanDeg: 0.04 },
    );
    expect(query).toContain('way["highway"');
    expect(bbox.north - bbox.south).toBeCloseTo(0.04, 4);
    expect(bboxCacheKey(bbox)).toContain('osm:');
    expect(WORLD_REGION_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(DEFAULT_WORLD_REGION.id).toBe('rshs3-olongapo');
  });

  it('parses Overpass JSON into a directed RoadGraph with BMSSP parity', () => {
    const full = parseOverpassToRoadGraph(SAMPLE_OSM, {
      regionLabel: 'Sample Kalayaan',
      keepLargestComponent: false,
      compressIntermediateNodes: true,
    });
    const conn = analyzeWeakConnectivity(full);
    expect(conn.report.componentCount).toBe(2);

    const mainOnly = extractLargestComponent(full);
    // Node 2 was intermediate in way 100 and compressed out; nodes 1, 3, 4 remain.
    expect(mainOnly.nodeCount).toBe(3);
    // 1<->3 (2 directed), 3->4 (1 oneway), 1->4 (reverse of 4->1) = 4 directed edges
    expect(mainOnly.edgeCount).toBe(4);

    const bmssp = runBmssp(mainOnly, [0]);
    const oracle = runDijkstraBounded(mainOnly, [0]);
    expect(verifyBmsspParity(bmssp, oracle).exactMatch).toBe(true);
  });

  it('stores and evicts LRU entries in RoadGraphCache memory tier', async () => {
    const cache = new RoadGraphCache(2, 60_000);
    await cache.set('a', SAMPLE_OSM, 'A');
    await cache.set('b', SAMPLE_OSM, 'B');
    expect(await cache.get('a')).not.toBeNull(); // refreshes 'a'
    await cache.set('c', SAMPLE_OSM, 'C'); // evicts 'b'
    expect(cache.memorySize).toBe(2);
    expect(await cache.get('b')).toBeNull();
    expect(await cache.get('a')).not.toBeNull();
    expect(await cache.get('c')).not.toBeNull();
  });
});
