import { describe, expect, it } from 'vitest';
import { buildRoadGraph } from './road-graph.builder';
import { computeDriverRouteOptions } from './route-options';

describe('Multi-weight BMSSP route options (Waze / Google Maps style)', () => {
  it('selects distinct fastest, shortest, and safest corridors based on road weights', () => {
    const graph = buildRoadGraph(
      [
        { id: 'S', lat: 14.8289, lng: 120.3147 },
        { id: 'H1', lat: 14.832, lng: 120.308 },
        { id: 'A1', lat: 14.827, lng: 120.308 },
        { id: 'M1', lat: 14.829, lng: 120.306 },
        { id: 'T', lat: 14.8264, lng: 120.302 },
      ],
      [
        // Fast highway loop: longest distance, fastest ETA
        { from: 0, to: 1, distanceMeters: 1500, durationSeconds: 45, highway: 'trunk', roadName: 'Subic-Tipo Expressway' },
        { from: 1, to: 4, distanceMeters: 1500, durationSeconds: 45, highway: 'trunk', roadName: 'Subic-Tipo Expressway' },
        // Short narrow alley: shortest distance, slow + penalized on safest
        { from: 0, to: 2, distanceMeters: 450, durationSeconds: 90, highway: 'service', roadName: 'Narrow Service Alley' },
        { from: 2, to: 4, distanceMeters: 450, durationSeconds: 90, highway: 'service', roadName: 'Narrow Service Alley' },
        // Wide main arterial: slightly slower than expressway, preferred on safest (100 * 0.88 = 88 < 90 * 1.1 = 99)
        { from: 0, to: 3, distanceMeters: 850, durationSeconds: 50, highway: 'primary', roadName: 'Rizal Highway' },
        { from: 3, to: 4, distanceMeters: 850, durationSeconds: 50, highway: 'primary', roadName: 'Rizal Highway' },
      ],
    );

    const res = computeDriverRouteOptions(graph, [0], 4);
    expect(res.bmsspRuns).toBeGreaterThanOrEqual(4);
    expect(res.options.length).toBeGreaterThanOrEqual(3);

    const recommended = res.options[0];
    expect(recommended.isRecommended).toBe(true);
    expect(recommended.viaRoad).toBe('Subic-Tipo Expressway');
    expect(recommended.deltaDurationSeconds).toBe(0);

    const shortest = res.options.find((o) => o.badges.includes('Shortest'));
    expect(shortest?.viaRoad).toBe('Narrow Service Alley');

    const safest = res.options.find((o) => o.badges.includes('Safest'));
    expect(safest?.viaRoad).toBe('Rizal Highway');
  });

  it('discovers a penalized alternate corridor when one highway wins every weight profile', () => {
    const graph = buildRoadGraph(
      [
        { lat: 14.8289, lng: 120.3147 },
        { lat: 14.83, lng: 120.31 },
        { lat: 14.826, lng: 120.31 },
        { lat: 14.8264, lng: 120.305 },
      ],
      [
        // Dominant primary road
        { from: 0, to: 1, distanceMeters: 500, durationSeconds: 30, highway: 'primary', roadName: 'Rizal Highway' },
        { from: 1, to: 3, distanceMeters: 500, durationSeconds: 30, highway: 'primary', roadName: 'Rizal Highway' },
        // Competitive alternate corridor
        { from: 0, to: 2, distanceMeters: 620, durationSeconds: 42, highway: 'secondary', roadName: 'Kalayaan Avenue' },
        { from: 2, to: 3, distanceMeters: 620, durationSeconds: 42, highway: 'secondary', roadName: 'Kalayaan Avenue' },
      ],
    );

    const res = computeDriverRouteOptions(graph, [0], 3);
    expect(res.options.length).toBe(2);
    expect(res.options[0].viaRoad).toBe('Rizal Highway');
    expect(res.options[1].isAlternate).toBe(true);
    expect(res.options[1].viaRoad).toBe('Kalayaan Avenue');
    expect(res.options[1].deltaDurationSeconds).toBeCloseTo(24, 1);
  });
});
