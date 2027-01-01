import { describe, expect, it } from 'vitest';
import { compareBmsspKey, computeBmsspParameters, INF_KEY, makeBoundKey } from './bmssp.types';
import {
  bboxAreaKm2,
  bboxCenter,
  bboxContains,
  clampBoundingBox,
  computeBearingDeg,
  formatDistance,
  formatDuration,
  haversineMeters,
} from './geo.util';
import { buildRoadGraph, computeDegreeStats } from './road-graph.builder';
import { SpatialGridIndex } from './spatial-grid.index';

describe('BMSSP graph foundation and geometry', () => {
  it('orders BmsspKey strictly by (dist, hops, vertexId)', () => {
    expect(
      compareBmsspKey(
        { dist: 5, hops: 2, vertexId: 10 },
        { dist: 6, hops: 0, vertexId: 0 },
      ),
    ).toBe(-1);
    expect(
      compareBmsspKey(
        { dist: 5, hops: 1, vertexId: 99 },
        { dist: 5, hops: 2, vertexId: 0 },
      ),
    ).toBe(-1);
    expect(
      compareBmsspKey(
        { dist: 5, hops: 2, vertexId: 3 },
        { dist: 5, hops: 2, vertexId: 7 },
      ),
    ).toBe(-1);
    expect(compareBmsspKey(makeBoundKey(Infinity), INF_KEY)).toBe(0);
  });

  it('computes theoretical k, t, maxLevel parameters safely', () => {
    const small = computeBmsspParameters(1);
    expect(small.k).toBe(1);
    expect(small.t).toBe(1);
    expect(small.maxLevel).toBe(0);

    const large = computeBmsspParameters(1024);
    expect(large.k).toBe(Math.floor(Math.cbrt(10)));
    expect(large.t).toBe(Math.floor(10 ** (2 / 3)));
    expect(large.maxLevel).toBeGreaterThanOrEqual(1);
    expect(2 ** (large.maxLevel * large.t)).toBeGreaterThanOrEqual(1024);
  });

  it('computes haversine distance, bearing, and bounding box helpers', () => {
    const dist = haversineMeters(14.8289, 120.3147, 14.8264, 120.3095);
    expect(dist).toBeGreaterThan(580);
    expect(dist).toBeLessThan(660);

    const eastBearing = computeBearingDeg(14.8, 120.3, 14.8, 120.35);
    expect(eastBearing).toBeCloseTo(90, 0);

    const bbox = clampBoundingBox({ south: 14.0, west: 120.0, north: 15.0, east: 121.0 }, 0.05);
    expect(bbox.north - bbox.south).toBeCloseTo(0.05, 4);
    expect(bbox.east - bbox.west).toBeCloseTo(0.05, 4);
    expect(bboxContains(bbox, bboxCenter(bbox))).toBe(true);
    expect(bboxAreaKm2(bbox)).toBeGreaterThan(20);
    expect(formatDistance(420)).toBe('420 m');
    expect(formatDistance(2450)).toBe('2.45 km');
    expect(formatDuration(125)).toBe('2m 5s');
  });

  it('builds valid CSR directed RoadGraph skipping invalid and self-loop edges', () => {
    const graph = buildRoadGraph(
      [
        { id: 'A', lat: 14.8289, lng: 120.3147 },
        { id: 'B', lat: 14.8295, lng: 120.3155 },
        { id: 'C', lat: 14.8301, lng: 120.3160 },
        { id: 'ISO', lat: 14.8350, lng: 120.3200 },
      ],
      [
        { from: 0, to: 1, distanceMeters: 120, durationSeconds: 12, roadName: 'Kalayaan Rd' },
        { from: 0, to: 2, distanceMeters: 250, durationSeconds: 20, roadName: 'Rizal Hwy' },
        { from: 1, to: 1, distanceMeters: 50 }, // self-loop skipped
        { from: 0, to: 99, distanceMeters: 10 }, // invalid index skipped
        { from: 1, to: 2, distanceMeters: -5 }, // negative weight skipped
      ],
      { regionLabel: 'Test RSHS III' },
    );

    expect(graph.nodeCount).toBe(4);
    expect(graph.edgeCount).toBe(2);
    expect(graph.head[1] - graph.head[0]).toBe(2);

    const stats = computeDegreeStats(graph);
    expect(stats.maxOutDegree).toBe(2);
    expect(stats.isolatedNodes).toBe(1);
  });

  it('snaps GPS coordinates to nearest road graph node with SpatialGridIndex', () => {
    const graph = buildRoadGraph(
      [
        { lat: 14.8289, lng: 120.3147 },
        { lat: 14.8264, lng: 120.3095 },
        { lat: 14.8350, lng: 120.3220 },
      ],
      [{ from: 0, to: 1, distanceMeters: 620 }],
    );

    const index = new SpatialGridIndex(graph, 0.002);
    const snap = index.findNearest(14.8265, 120.3096);
    expect(snap?.vertexId).toBe(1);
    expect(snap!.snapDistanceMeters).toBeLessThan(30);

    const topTwo = index.findKNearest(14.8289, 120.3147, 2);
    expect(topTwo.map((r) => r.vertexId)).toEqual([0, 1]);
  });
});
