import { haversineMeters } from '../bmssp/geo.util.ts';
import {
  BoundingBox,
  GraphEdgeInput,
  GraphNodeInput,
  RoadGraph,
  RoadGraphMetadata,
} from '../bmssp/graph.types.ts';
import { buildRoadGraph } from '../bmssp/road-graph.builder.ts';
import { extractLargestComponent } from './connectivity.ts';
import { isDriveableWay, parseMaxSpeedKph, parseOnewayMode, resolveRoadName } from './osm-tags.ts';
import { DEFAULT_OVERPASS_ATTRIBUTION } from './overpass-query.ts';

export interface OverpassNodeElement {
  readonly type: 'node';
  readonly id: number;
  readonly lat: number;
  readonly lon: number;
}

export interface OverpassWayElement {
  readonly type: 'way';
  readonly id: number;
  readonly nodes: readonly number[];
  readonly tags?: Record<string, string>;
}

export type OverpassElement =
  | OverpassNodeElement
  | OverpassWayElement
  | { readonly type: string; readonly id: number };

export interface OverpassResponse {
  readonly elements: readonly OverpassElement[];
}

export interface ParseOverpassOptions {
  readonly regionLabel: string;
  readonly bbox?: BoundingBox;
  readonly source?: 'overpass' | 'snapshot';
  readonly mirrorUsed?: string;
  readonly keepLargestComponent?: boolean;
  readonly compressIntermediateNodes?: boolean;
}

/**
 * Parses a raw OpenStreetMap Overpass API JSON response into a directed CSR
 * RoadGraph with true Haversine edge lengths, speed-derived travel durations,
 * one-way restrictions, and preserved polyline geometry.
 */
export function parseOverpassToRoadGraph(
  payload: OverpassResponse,
  options: ParseOverpassOptions,
): RoadGraph {
  const nodeCoords = new Map<number, [number, number]>();
  const ways: OverpassWayElement[] = [];

  for (let i = 0; i < payload.elements.length; i++) {
    const el = payload.elements[i];
    if (el.type === 'node') {
      const n = el as OverpassNodeElement;
      if (Number.isFinite(n.lat) && Number.isFinite(n.lon)) {
        nodeCoords.set(n.id, [n.lat, n.lon]);
      }
    } else if (el.type === 'way') {
      const w = el as OverpassWayElement;
      if (Array.isArray(w.nodes) && w.nodes.length >= 2 && isDriveableWay(w.tags)) {
        ways.push(w);
      }
    }
  }

  // Count how many ways reference each OSM node so we know true intersections.
  const refCount = new Map<number, number>();
  for (let i = 0; i < ways.length; i++) {
    const nds = ways[i].nodes;
    for (let j = 0; j < nds.length; j++) {
      const id = nds[j];
      if (!nodeCoords.has(id)) continue;
      const isEndpoint = j === 0 || j === nds.length - 1;
      refCount.set(id, (refCount.get(id) ?? 0) + (isEndpoint ? 2 : 1));
    }
  }

  const compress = options.compressIntermediateNodes ?? true;
  const osmToIdx = new Map<number, number>();
  const nodes: GraphNodeInput[] = [];
  const edges: GraphEdgeInput[] = [];

  const getOrCreateVertex = (osmId: number): number => {
    const existing = osmToIdx.get(osmId);
    if (existing !== undefined) return existing;
    const coord = nodeCoords.get(osmId)!;
    const idx = nodes.length;
    osmToIdx.set(osmId, idx);
    nodes.push({ id: `osm:${osmId}`, osmId, lat: coord[0], lng: coord[1] });
    return idx;
  };

  for (let i = 0; i < ways.length; i++) {
    const way = ways[i];
    const tags = way.tags ?? {};
    const highway = tags['highway'] ?? 'road';
    const roadName = resolveRoadName(tags);
    const maxSpeedKph = parseMaxSpeedKph(tags);
    const speedMps = (maxSpeedKph * 1000) / 3600;
    const onewayMode = parseOnewayMode(tags);

    let segStartOsm: number | null = null;
    let segCoords: Array<[number, number]> = [];
    let segDist = 0;

    for (let j = 0; j < way.nodes.length; j++) {
      const osmId = way.nodes[j];
      const coord = nodeCoords.get(osmId);
      if (!coord) {
        segStartOsm = null;
        segCoords = [];
        segDist = 0;
        continue;
      }

      if (segStartOsm === null) {
        segStartOsm = osmId;
        segCoords = [coord];
        segDist = 0;
        continue;
      }

      const prevCoord = segCoords[segCoords.length - 1];
      segDist += haversineMeters(prevCoord[0], prevCoord[1], coord[0], coord[1]);
      segCoords.push(coord);

      const isEndpoint = j === way.nodes.length - 1;
      const isJunction = (refCount.get(osmId) ?? 0) >= 2;
      if (!compress || isEndpoint || isJunction) {
        if (segStartOsm !== osmId && segDist > 0) {
          const fromIdx = getOrCreateVertex(segStartOsm);
          const toIdx = getOrCreateVertex(osmId);
          const durationSec = Math.max(0.05, segDist / speedMps);
          const isOneway = onewayMode !== 'both';

          if (onewayMode === 'forward' || onewayMode === 'both') {
            edges.push({
              from: fromIdx,
              to: toIdx,
              distanceMeters: segDist,
              durationSeconds: durationSec,
              geometry: segCoords,
              roadName,
              highway,
              maxSpeedKph,
              oneway: isOneway,
              osmWayId: way.id,
            });
          }

          if (onewayMode === 'reverse' || onewayMode === 'both') {
            edges.push({
              from: toIdx,
              to: fromIdx,
              distanceMeters: segDist,
              durationSeconds: durationSec,
              geometry: [...segCoords].reverse(),
              roadName,
              highway,
              maxSpeedKph,
              oneway: isOneway,
              osmWayId: way.id,
            });
          }
        }

        segStartOsm = osmId;
        segCoords = [coord];
        segDist = 0;
      }
    }
  }

  const metadata: Partial<RoadGraphMetadata> = {
    source: options.source ?? 'overpass',
    regionLabel: options.regionLabel,
    bbox: options.bbox,
    fetchedAt: new Date().toISOString(),
    attribution: DEFAULT_OVERPASS_ATTRIBUTION,
    mirrorUsed: options.mirrorUsed,
    wayCount: ways.length,
    originalNodeCount: nodes.length,
  };

  const rawGraph = buildRoadGraph(nodes, edges, metadata);
  if (options.keepLargestComponent === false || rawGraph.nodeCount === 0) {
    return rawGraph;
  }
  return extractLargestComponent(rawGraph);
}
