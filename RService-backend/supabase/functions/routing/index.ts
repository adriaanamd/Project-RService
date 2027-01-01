import {
  buildCorsHeaders,
  getSubPath,
  jsonResponse,
  parseJsonBody,
} from '../_shared/cors.ts';
import { createServiceClient, requireAuthenticatedUser } from '../_shared/supabase.ts';
import { runBmssp } from './bmssp/bmssp-solver.ts';
import type { CostMetric, ReconstructedPath } from './bmssp/bmssp.types.ts';
import { computeDriverRouteOptions } from './bmssp/route-options.ts';
import {
  projectConstantDegreeDistances,
  toConstantDegreeGraph,
} from './bmssp/constant-degree.ts';
import { runDijkstraBounded, verifyBmsspParity } from './bmssp/dijkstra-reference.ts';
import type { BoundingBox, LatLng, RoadGraph } from './bmssp/graph.types.ts';
import { reconstructPaths, summarizeVoronoiPartition } from './bmssp/path-reconstruct.ts';
import { SpatialGridIndex } from './bmssp/spatial-grid.index.ts';
import { fetchOverpassRoadNetwork } from './osm/overpass-client.ts';
import { type OverpassResponse, parseOverpassToRoadGraph } from './osm/overpass-parser.ts';
import { WORLD_REGION_PRESETS } from './osm/world-regions.ts';
import {
  bboxIntersectsServiceArea,
  clampBboxToServiceArea,
  SERVICE_AREA_ATTRIBUTION,
  SERVICE_AREA_BBOX,
  SERVICE_AREA_NAME,
  SERVICE_AREA_POLYGONS,
  validatePointsInServiceArea,
} from './service-area.ts';
import {
  RSHS3_DEFAULT_STOPS,
  type RoutingStopKind,
  stopsForRegion,
  type TripDirection,
} from './stops.ts';

export interface RouteRequestBody {
  bbox?: BoundingBox;
  regionLabel?: string;
  /** Optional inline raw Overpass JSON payload (e.g. bundled offline snapshot). */
  overpassPayload?: OverpassResponse;
  sources?: LatLng[];
  targets?: LatLng[];
  /** Optional semantic stop metadata aligned with `sources` and `targets`. */
  sourceKinds?: RoutingStopKind[];
  targetKinds?: RoutingStopKind[];
  sourceLabels?: string[];
  targetLabels?: string[];
  tripDirection?: TripDirection;
  metric?: CostMetric;
  bound?: number | null;
  useConstantDegree?: boolean;
  recordTrace?: boolean;
  maxTraceEvents?: number;
}

export interface SolvedRoutingResponse {
  regionLabel: string;
  tripDirection: TripDirection;
  nodeCount: number;
  edgeCount: number;
  snappedSources: Array<{
    input: LatLng;
    vertexId: number;
    lat: number;
    lng: number;
    snapDistanceMeters: number;
    kind: RoutingStopKind;
    label: string;
  }>;
  snappedTargets: Array<{
    input: LatLng;
    vertexId: number;
    lat: number;
    lng: number;
    snapDistanceMeters: number;
    kind: RoutingStopKind;
    label: string;
  }>;
  paths: ReconstructedPath[];
  /** Reachable destination indices ordered by ascending shortest-path travel cost. */
  orderedTargetIndices: number[];
  voronoi: ReturnType<typeof summarizeVoronoiPartition>;
  pivotCoords: Array<[number, number]>;
  metrics: ReturnType<typeof runBmssp>['metrics'];
  trace: ReturnType<typeof runBmssp>['trace'];
}

export function isValidBbox(bbox: BoundingBox | undefined): bbox is BoundingBox {
  if (!bbox) return false;
  return (
    Number.isFinite(bbox.south) &&
    Number.isFinite(bbox.west) &&
    Number.isFinite(bbox.north) &&
    Number.isFinite(bbox.east) &&
    bbox.south < bbox.north &&
    bbox.west < bbox.east &&
    bbox.south >= -85 &&
    bbox.north <= 85 &&
    bbox.west >= -180 &&
    bbox.east <= 180
  );
}

function isValidLatLngList(list: unknown): list is LatLng[] {
  if (!Array.isArray(list) || list.length === 0) return false;
  return list.every(
    (p) =>
      p &&
      typeof p === 'object' &&
      Number.isFinite((p as LatLng).lat) &&
      Number.isFinite((p as LatLng).lng),
  );
}

export function solveBmsspOnGraph(
  graph: RoadGraph,
  spatialIndex: SpatialGridIndex,
  body: RouteRequestBody,
): SolvedRoutingResponse {
  const sourcesInput = body.sources ?? [];
  const targetsInput = body.targets ?? [];
  const metric: CostMetric = body.metric === 'duration' ? 'duration' : 'distance';
  const bound =
    typeof body.bound === 'number' && Number.isFinite(body.bound) && body.bound > 0
      ? body.bound
      : Number.POSITIVE_INFINITY;

  const snappedSources = sourcesInput
    .map((input, idx) => {
      const snap = spatialIndex.findNearest(input.lat, input.lng);
      return snap
        ? {
            input,
            ...snap,
            kind: body.sourceKinds?.[idx] ?? ('shuttle' as RoutingStopKind),
            label: body.sourceLabels?.[idx] ?? `Source ${idx + 1}`,
          }
        : null;
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  const snappedTargets = targetsInput
    .map((input, idx) => {
      const snap = spatialIndex.findNearest(input.lat, input.lng);
      return snap
        ? {
            input,
            ...snap,
            kind: body.targetKinds?.[idx] ?? ('student_home' as RoutingStopKind),
            label: body.targetLabels?.[idx] ?? `Stop ${idx + 1}`,
          }
        : null;
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  const sourceVertices = snappedSources.map((s) => s.vertexId);
  const targetVertices = snappedTargets.map((t) => t.vertexId);

  let bmsspResult = runBmssp(graph, sourceVertices, {
    metric,
    bound,
    recordTrace: body.recordTrace === true,
    maxTraceEvents: Math.min(2000, Math.max(50, body.maxTraceEvents ?? 600)),
  });

  if (body.useConstantDegree) {
    const tx = toConstantDegreeGraph(graph);
    const txSources = sourceVertices.map((s) => tx.originalToEntry[s]);
    const txResult = runBmssp(tx.graph, txSources, { metric, bound });
    const projected = projectConstantDegreeDistances(tx, txResult);
    // Keep original path tree while confirming exact constant-degree distance projection.
    for (let v = 0; v < graph.nodeCount; v++) {
      bmsspResult.dist[v] = projected[v];
    }
    bmsspResult = {
      ...bmsspResult,
      metrics: {
        ...bmsspResult.metrics,
        n: txResult.metrics.n,
        m: txResult.metrics.m,
        relaxations: txResult.metrics.relaxations,
        executionMs: txResult.metrics.executionMs,
      },
    };
  }

  const paths = reconstructPaths(graph, bmsspResult, targetVertices, bound);
  const orderedTargetIndices = paths
    .map((path, index) => ({ index, cost: path.totalCost, reachable: path.reachable }))
    .filter((entry) => entry.reachable)
    .sort((a, b) => a.cost - b.cost)
    .map((entry) => entry.index);
  const voronoi = summarizeVoronoiPartition(graph, bmsspResult, bound);
  const pivotCoords: Array<[number, number]> = bmsspResult.pivotVertices
    .slice(0, 500)
    .map((v) => [graph.lats[v], graph.lngs[v]]);

  return {
    regionLabel: body.regionLabel ?? graph.metadata.regionLabel,
    tripDirection: body.tripDirection ?? 'multi_stop',
    nodeCount: graph.nodeCount,
    edgeCount: graph.edgeCount,
    snappedSources,
    snappedTargets,
    paths,
    orderedTargetIndices,
    voronoi,
    pivotCoords,
    metrics: bmsspResult.metrics,
    trace: bmsspResult.trace,
  };
}

async function resolveGraph(
  body: RouteRequestBody,
): Promise<{ graph: RoadGraph; spatialIndex: SpatialGridIndex }> {
  if (body.overpassPayload?.elements?.length) {
    const graph = parseOverpassToRoadGraph(body.overpassPayload, {
      regionLabel: body.regionLabel ?? 'Uploaded OSM Snapshot',
      bbox: isValidBbox(body.bbox) ? body.bbox : undefined,
      source: 'snapshot',
    });
    return { graph, spatialIndex: new SpatialGridIndex(graph) };
  }

  if (!isValidBbox(body.bbox)) {
    throw new Error('INVALID_BBOX: Provide a valid bbox or overpassPayload');
  }

  const clippedBbox = clampBboxToServiceArea(body.bbox);
  if (!clippedBbox) {
    throw new Error('OUTSIDE_SERVICE_AREA: Bounding box must lie within Bataan, Zambales, and Pampanga');
  }

  const network = await fetchOverpassRoadNetwork(
    clippedBbox,
    body.regionLabel ?? SERVICE_AREA_NAME,
  );
  return { graph: network.graph, spatialIndex: network.spatialIndex };
}

export async function handleRoutingRequest(req: Request): Promise<Response> {
  const origin = req.headers.get('Origin');
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(origin) });
  }

  try {
    const service = createServiceClient();
    const user = await requireAuthenticatedUser(req, service);
    if (!user) {
      return jsonResponse({ error: 'Unauthorized' }, 401, origin);
    }

    const subPath = getSubPath(req, 'routing');

    if (req.method === 'GET' && subPath === '/regions') {
      return jsonResponse(
        {
          serviceArea: {
            name: SERVICE_AREA_NAME,
            attribution: SERVICE_AREA_ATTRIBUTION,
            bbox: SERVICE_AREA_BBOX,
            provinces: SERVICE_AREA_POLYGONS.map((p) => ({
              name: p.name,
              provinceGroup: p.provinceGroup,
              osmRelationId: p.osmRelationId,
              bbox: p.bbox,
            })),
          },
          regions: WORLD_REGION_PRESETS,
          defaultStops: RSHS3_DEFAULT_STOPS,
        },
        200,
        origin,
      );
    }

    if (req.method === 'GET' && subPath === '/stops') {
      const url = new URL(req.url);
      const regionId = url.searchParams.get('regionId')?.trim() || 'rshs3-olongapo';
      return jsonResponse({ regionId, stops: stopsForRegion(regionId) }, 200, origin);
    }

    if (req.method === 'GET' && subPath === '/network') {
      const url = new URL(req.url);
      const bbox: BoundingBox = {
        south: Number(url.searchParams.get('south')),
        west: Number(url.searchParams.get('west')),
        north: Number(url.searchParams.get('north')),
        east: Number(url.searchParams.get('east')),
      };
      if (!isValidBbox(bbox)) {
        return jsonResponse({ error: 'Invalid bounding box parameters' }, 400, origin);
      }
      if (!bboxIntersectsServiceArea(bbox)) {
        return jsonResponse(
          { error: `Viewport is outside the ${SERVICE_AREA_NAME} service boundary` },
          400,
          origin,
        );
      }
      const clipped = clampBboxToServiceArea(bbox)!;
      const label = url.searchParams.get('label')?.trim() || SERVICE_AREA_NAME;
      const forceRefresh = url.searchParams.get('refresh') === '1';

      const network = await fetchOverpassRoadNetwork(clipped, label, { forceRefresh });
      return jsonResponse(
        {
          regionLabel: network.regionLabel,
          mirrorUsed: network.mirrorUsed,
          nodeCount: network.graph.nodeCount,
          edgeCount: network.graph.edgeCount,
          payload: network.payload,
        },
        200,
        origin,
      );
    }

    if (req.method === 'POST' && subPath === '/bmssp') {
      const body = await parseJsonBody<RouteRequestBody>(req);
      if (!isValidLatLngList(body.sources)) {
        return jsonResponse({ error: 'sources must be a non-empty array of {lat, lng}' }, 400, origin);
      }
      if (!validatePointsInServiceArea(body.sources).valid) {
        return jsonResponse(
          { error: `All source coordinates must be inside ${SERVICE_AREA_NAME}` },
          400,
          origin,
        );
      }
      if (body.targets?.length && !validatePointsInServiceArea(body.targets).valid) {
        return jsonResponse(
          { error: `All destination coordinates must be inside ${SERVICE_AREA_NAME}` },
          400,
          origin,
        );
      }
      const { graph, spatialIndex } = await resolveGraph(body);
      const result = solveBmsspOnGraph(graph, spatialIndex, body);
      return jsonResponse(result, 200, origin);
    }

    if (req.method === 'POST' && subPath === '/compare') {
      const body = await parseJsonBody<RouteRequestBody>(req);
      if (!isValidLatLngList(body.sources)) {
        return jsonResponse({ error: 'sources must be a non-empty array of {lat, lng}' }, 400, origin);
      }
      if (!validatePointsInServiceArea(body.sources).valid) {
        return jsonResponse(
          { error: `All source coordinates must be inside ${SERVICE_AREA_NAME}` },
          400,
          origin,
        );
      }
      if (body.targets?.length && !validatePointsInServiceArea(body.targets).valid) {
        return jsonResponse(
          { error: `All destination coordinates must be inside ${SERVICE_AREA_NAME}` },
          400,
          origin,
        );
      }
      const { graph, spatialIndex } = await resolveGraph(body);
      const bmsspResponse = solveBmsspOnGraph(graph, spatialIndex, body);
      const metric: CostMetric = body.metric === 'duration' ? 'duration' : 'distance';
      const bound =
        typeof body.bound === 'number' && Number.isFinite(body.bound) && body.bound > 0
          ? body.bound
          : Number.POSITIVE_INFINITY;
      const sourceVertices = bmsspResponse.snappedSources.map((s) => s.vertexId);
      const bmsspRaw = runBmssp(graph, sourceVertices, { metric, bound });
      const dijkstraRaw = runDijkstraBounded(graph, sourceVertices, { metric, bound });
      const parity = verifyBmsspParity(bmsspRaw, dijkstraRaw, bound);

      return jsonResponse(
        {
          ...bmsspResponse,
          dijkstraMetrics: dijkstraRaw.metrics,
          parity,
        },
        200,
        origin,
      );
    }

    if (req.method === 'POST' && subPath === '/alternatives') {
      const body = await parseJsonBody<RouteRequestBody>(req);
      if (!isValidLatLngList(body.sources) || !isValidLatLngList(body.targets)) {
        return jsonResponse(
          { error: 'sources and targets must be non-empty arrays of {lat, lng}' },
          400,
          origin,
        );
      }
      if (
        !validatePointsInServiceArea(body.sources).valid ||
        !validatePointsInServiceArea(body.targets).valid
      ) {
        return jsonResponse(
          { error: `All coordinates must be inside ${SERVICE_AREA_NAME}` },
          400,
          origin,
        );
      }

      const { graph, spatialIndex } = await resolveGraph(body);
      const sourceVertices = body.sources
        .map((p) => spatialIndex.findNearest(p.lat, p.lng)?.vertexId)
        .filter((v): v is number => v !== undefined);
      const targetVertex = spatialIndex.findNearest(body.targets[0].lat, body.targets[0].lng)?.vertexId;
      if (sourceVertices.length === 0 || targetVertex === undefined) {
        return jsonResponse({ error: 'Unable to snap coordinates to road network' }, 400, origin);
      }
      const bound =
        typeof body.bound === 'number' && Number.isFinite(body.bound) && body.bound > 0
          ? body.bound
          : Number.POSITIVE_INFINITY;
      const result = computeDriverRouteOptions(graph, sourceVertices, targetVertex, { bound });
      return jsonResponse(result, 200, origin);
    }

    return jsonResponse({ error: 'Not found' }, 404, origin);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error';
    if (
      message.includes('Invalid JSON') ||
      message.startsWith('INVALID_BBOX') ||
      message.startsWith('OUTSIDE_SERVICE_AREA')
    ) {
      return jsonResponse({ error: message }, 400, origin);
    }
    if (message.includes('Overpass') || message.includes('HTTP')) {
      return jsonResponse({ error: message }, 502, origin);
    }
    return jsonResponse({ error: message }, 500, origin);
  }
}

if (import.meta.main) {
  Deno.serve(handleRoutingRequest);
}
