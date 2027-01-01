import { CostMetric } from './bmssp.types.ts';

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

export function getEdgeWeights(graph: RoadGraph, metric: CostMetric): Float64Array {
  return metric === 'duration' ? graph.durations : graph.distances;
}
