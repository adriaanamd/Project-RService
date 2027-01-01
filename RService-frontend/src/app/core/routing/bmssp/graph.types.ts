import { CostMetric } from './bmssp.types';

export interface LatLng {
  readonly lat: number;
  readonly lng: number;
}

export interface BoundingBox {
  readonly south: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
}

export interface GraphNodeInput {
  readonly id?: string;
  readonly lat: number;
  readonly lng: number;
  readonly osmId?: number;
}

export interface GraphEdgeInput {
  readonly from: number;
  readonly to: number;
  /** Length in meters (or generic positive cost for synthetic test graphs). */
  readonly distanceMeters: number;
  /** Travel duration in seconds. Defaults to distanceMeters when omitted. */
  readonly durationSeconds?: number;
  /** Intermediate polyline coordinates [lat, lng] including endpoints if available. */
  readonly geometry?: ReadonlyArray<readonly [number, number]>;
  readonly roadName?: string;
  readonly highway?: string;
  readonly maxSpeedKph?: number;
  readonly oneway?: boolean;
  readonly osmWayId?: number;
}

export interface GraphEdgeMeta {
  readonly edgeId: number;
  readonly from: number;
  readonly to: number;
  readonly distanceMeters: number;
  readonly durationSeconds: number;
  readonly roadName: string;
  readonly highway: string;
  readonly maxSpeedKph: number;
  readonly oneway: boolean;
  readonly osmWayId?: number;
  readonly geometry: ReadonlyArray<readonly [number, number]>;
}

export interface RoadGraphMetadata {
  readonly source: 'overpass' | 'snapshot' | 'synthetic';
  readonly regionLabel: string;
  readonly bbox: BoundingBox;
  readonly fetchedAt: string;
  readonly attribution: string;
  readonly mirrorUsed?: string;
  readonly wayCount?: number;
  readonly originalNodeCount?: number;
  readonly connectedComponentRatio?: number;
}

/**
 * Compact directed road graph stored in Compressed Sparse Row (CSR) layout
 * for cache-friendly edge relaxation in BMSSP and Dijkstra.
 */
export interface RoadGraph {
  readonly nodeCount: number;
  readonly edgeCount: number;
  /** Node IDs aligned with dense integer vertex indices [0 .. nodeCount - 1]. */
  readonly nodeIds: readonly string[];
  /** Node OSM IDs when constructed from OpenStreetMap data. */
  readonly osmNodeIds: Float64Array;
  readonly lats: Float64Array;
  readonly lngs: Float64Array;
  /** CSR row offsets of length nodeCount + 1. Outgoing edges of u are [head[u], head[u + 1]). */
  readonly head: Int32Array;
  /** Destination vertex index for each directed edge. */
  readonly to: Int32Array;
  /** Source vertex index for each directed edge (useful for rendering and transforms). */
  readonly from: Int32Array;
  /** Edge lengths in meters. */
  readonly distances: Float64Array;
  /** Edge travel durations in seconds. */
  readonly durations: Float64Array;
  /** Edge metadata aligned with CSR edge indices. */
  readonly edgeMeta: readonly GraphEdgeMeta[];
  readonly metadata: RoadGraphMetadata;
}

export function computeEdgeWeightArray(graph: RoadGraph, metric: CostMetric): Float64Array {
  if (metric === 'duration') return graph.durations;
  if (metric === 'distance') return graph.distances;

  const out = new Float64Array(graph.edgeCount);
  for (let e = 0; e < graph.edgeCount; e++) {
    const meta = graph.edgeMeta[e];
    const hw = meta.highway;

    if (metric === 'safest') {
      // School-shuttle safety profile: favor wider collector/arterial roads and
      // penalize narrow service alleys, living streets, and unlit shortcuts.
      let penalty = 1.0;
      if (hw === 'primary' || hw === 'primary_link' || hw === 'secondary' || hw === 'secondary_link') {
        penalty = 0.88;
      } else if (hw === 'tertiary' || hw === 'tertiary_link') {
        penalty = 0.96;
      } else if (hw === 'residential') {
        penalty = 1.25;
      } else if (hw === 'unclassified') {
        penalty = 1.35;
      } else if (hw === 'service' || hw === 'living_street') {
        penalty = 1.95;
      } else if (hw === 'motorway' || hw === 'motorway_link' || hw === 'trunk' || hw === 'trunk_link') {
        penalty = 1.1; // Moderate penalty vs divided arterial for school vans
      }
      out[e] = Math.max(0.05, meta.durationSeconds * penalty);
    } else {
      // Balanced profile: blends ETA, fuel distance (~35 km/h equivalent), and arterial comfort.
      const distAsSeconds = meta.distanceMeters / 9.72;
      const alleyBump = hw === 'service' || hw === 'living_street' ? 1.35 : 1.0;
      out[e] = Math.max(0.05, (0.55 * meta.durationSeconds + 0.45 * distAsSeconds) * alleyBump);
    }
  }
  return out;
}

export function getEdgeWeights(graph: RoadGraph, metric: CostMetric): Float64Array {
  return computeEdgeWeightArray(graph, metric);
}
