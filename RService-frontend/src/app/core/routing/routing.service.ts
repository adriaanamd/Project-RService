import { Injectable, inject, signal } from '@angular/core';
import { ApiClientService } from '../services/api-client.service';
import { runBmssp } from './bmssp/bmssp-solver';
import { BmsspMetrics, BmsspResult, CostMetric, ReconstructedPath } from './bmssp/bmssp.types';
import {
  projectConstantDegreeDistances,
  toConstantDegreeGraph,
} from './bmssp/constant-degree';
import {
  AlgorithmParityReport,
  runDijkstraBounded,
  verifyBmsspParity,
} from './bmssp/dijkstra-reference';
import { BoundingBox, LatLng, RoadGraph } from './bmssp/graph.types';
import {
  reconstructPaths,
  summarizeVoronoiPartition,
  VoronoiPartitionSummary,
} from './bmssp/path-reconstruct';
import { LoadedRoadNetwork, RoadNetworkService } from './osm/road-network.service';
import { DEFAULT_WORLD_REGION, WorldRegionPreset } from './osm/world-regions';

export interface RoutingPin {
  readonly id: string;
  readonly label: string;
  readonly lat: number;
  readonly lng: number;
  readonly kind: 'source' | 'target';
  readonly initials?: string;
}

export interface SnappedPin extends RoutingPin {
  readonly vertexId: number;
  readonly snappedLat: number;
  readonly snappedLng: number;
  readonly snapDistanceMeters: number;
}

export interface RoutingRunConfig {
  readonly metric: CostMetric;
  /** Upper bound B in meters (when metric='distance') or seconds (when 'duration'), or null for unbounded. */
  readonly bound: number | null;
  readonly useConstantDegree: boolean;
  readonly recordTrace: boolean;
  readonly compareWithDijkstra: boolean;
  readonly maxTraceEvents?: number;
}

export interface RoutingAssignment {
  readonly target: SnappedPin;
  readonly assignedSource: SnappedPin | null;
  readonly path: ReconstructedPath;
}

export interface RoutingComputation {
  readonly executionEngine: 'edge-function' | 'local-fallback';
  readonly graph: RoadGraph;
  readonly config: RoutingRunConfig;
  readonly snappedSources: SnappedPin[];
  readonly snappedTargets: SnappedPin[];
  readonly bmsspResult: BmsspResult | null;
  readonly dijkstraMetrics: BmsspMetrics | null;
  readonly bmsspMetrics: BmsspMetrics;
  readonly parity: AlgorithmParityReport | null;
  readonly assignments: RoutingAssignment[];
  readonly voronoi: VoronoiPartitionSummary[];
  readonly pivotCoords: Array<[number, number]>;
  readonly trace: BmsspResult['trace'];
}

interface EdgeRoutingResponse {
  regionLabel: string;
  nodeCount: number;
  edgeCount: number;
  snappedSources: Array<{ input: LatLng; vertexId: number; lat: number; lng: number; snapDistanceMeters: number }>;
  snappedTargets: Array<{ input: LatLng; vertexId: number; lat: number; lng: number; snapDistanceMeters: number }>;
  paths: ReconstructedPath[];
  voronoi: VoronoiPartitionSummary[];
  pivotCoords: Array<[number, number]>;
  metrics: BmsspMetrics;
  dijkstraMetrics?: BmsspMetrics;
  parity?: AlgorithmParityReport;
  trace: BmsspResult['trace'];
}

/**
 * Orchestrates BMSSP multi-source shortest-path routing across real OSM road
 * networks. Calls the authoritative Supabase `routing` Edge Function whenever
 * `VITE_API_BASE_URL` and a user session are active; falls back cleanly to the
 * local pure-TS engine in offline / demo mode.
 */
@Injectable({ providedIn: 'root' })
export class RoutingService {
  private readonly api = inject(ApiClientService);
  private readonly roadNetwork = inject(RoadNetworkService);

  readonly activeNetwork = this.roadNetwork.activeNetwork;
  readonly networkLoading = this.roadNetwork.loading;
  readonly networkError = this.roadNetwork.lastError;
  readonly computing = signal(false);
  readonly lastComputation = signal<RoutingComputation | null>(null);
  readonly lastError = signal<string | null>(null);

  async ensureDefaultNetwork(): Promise<LoadedRoadNetwork> {
    const existing = this.activeNetwork();
    if (existing) return existing;
    return this.roadNetwork.loadRegion(DEFAULT_WORLD_REGION);
  }

  async loadRegion(preset: WorldRegionPreset): Promise<LoadedRoadNetwork> {
    return this.roadNetwork.loadRegion(preset);
  }

  async loadViewport(
    bbox: BoundingBox,
    label = 'Current Map Viewport',
    forceRefresh = false,
  ): Promise<LoadedRoadNetwork> {
    return this.roadNetwork.loadBoundingBox(bbox, label, { forceRefresh });
  }

  cancelNetworkLoad(): void {
    this.roadNetwork.cancelPending();
  }

  async computeMultiSourceRoutes(
    network: LoadedRoadNetwork,
    sources: readonly RoutingPin[],
    targets: readonly RoutingPin[],
    config: RoutingRunConfig,
  ): Promise<RoutingComputation> {
    this.computing.set(true);
    this.lastError.set(null);

    try {
      const snappedSources = this.snapPins(network, sources);
      const snappedTargets = this.snapPins(network, targets);
      const bound =
        typeof config.bound === 'number' && Number.isFinite(config.bound) && config.bound > 0
          ? config.bound
          : Number.POSITIVE_INFINITY;

      if (snappedSources.length === 0) {
        throw new Error('Add at least one source pin or active shuttle to run BMSSP.');
      }

      // Prefer the authoritative Supabase Edge Function backend when configured.
      if (this.api.isConfigured() && this.api.session() && network.graph.metadata.source === 'overpass') {
        try {
          const endpoint = config.compareWithDijkstra ? 'routing/compare' : 'routing/bmssp';
          const edgeRes = await this.api.request<EdgeRoutingResponse>(endpoint, {
            method: 'POST',
            body: {
              bbox: network.graph.metadata.bbox,
              regionLabel: network.graph.metadata.regionLabel,
              sources: snappedSources.map((s) => ({ lat: s.lat, lng: s.lng })),
              targets: snappedTargets.map((t) => ({ lat: t.lat, lng: t.lng })),
              metric: config.metric,
              bound: Number.isFinite(bound) ? bound : null,
              useConstantDegree: config.useConstantDegree,
              recordTrace: config.recordTrace,
              maxTraceEvents: config.maxTraceEvents ?? 600,
            },
          });

          const localVoronoiOverlay = runBmssp(
            network.graph,
            snappedSources.map((s) => s.vertexId),
            { metric: config.metric, bound },
          );
          const sourceByVertex = new Map<number, SnappedPin>();
          for (const s of snappedSources) {
            sourceByVertex.set(s.vertexId, s);
          }

          const assignments: RoutingAssignment[] = snappedTargets.map((target, i) => {
            const path = edgeRes.paths[i];
            return {
              target,
              assignedSource:
                path?.reachable ? (sourceByVertex.get(path.sourceVertex) ?? null) : null,
              path,
            };
          });

          const computation: RoutingComputation = {
            executionEngine: 'edge-function',
            graph: network.graph,
            config,
            snappedSources,
            snappedTargets,
            bmsspResult: localVoronoiOverlay,
            dijkstraMetrics: edgeRes.dijkstraMetrics ?? null,
            bmsspMetrics: edgeRes.metrics,
            parity: edgeRes.parity ?? null,
            assignments,
            voronoi: edgeRes.voronoi,
            pivotCoords: edgeRes.pivotCoords,
            trace: edgeRes.trace ?? [],
          };
          this.lastComputation.set(computation);
          return computation;
        } catch {
          // Fall through cleanly to local pure-TS engine if backend request fails or is offline.
        }
      }

      const computation = this.computeLocally(network.graph, snappedSources, snappedTargets, config, bound);
      this.lastComputation.set(computation);
      return computation;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'BMSSP routing failed';
      this.lastError.set(msg);
      throw err;
    } finally {
      this.computing.set(false);
    }
  }

  /** Local pure-TS BMSSP execution (offline/demo mode and fallback). */
  computeLocally(
    graph: RoadGraph,
    snappedSources: SnappedPin[],
    snappedTargets: SnappedPin[],
    config: RoutingRunConfig,
    bound: number,
  ): RoutingComputation {
    const sourceVertices = snappedSources.map((s) => s.vertexId);
    const targetVertices = snappedTargets.map((t) => t.vertexId);

    let bmsspResult = runBmssp(graph, sourceVertices, {
      metric: config.metric,
      bound,
      recordTrace: config.recordTrace,
      maxTraceEvents: config.maxTraceEvents ?? 600,
    });

    if (config.useConstantDegree) {
      const tx = toConstantDegreeGraph(graph);
      const txSources = sourceVertices.map((s) => tx.originalToEntry[s]);
      const txResult = runBmssp(tx.graph, txSources, { metric: config.metric, bound });
      const projected = projectConstantDegreeDistances(tx, txResult);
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

    let dijkstraMetrics: BmsspMetrics | null = null;
    let parity: AlgorithmParityReport | null = null;

    if (config.compareWithDijkstra) {
      const oracle = runDijkstraBounded(graph, sourceVertices, {
        metric: config.metric,
        bound,
      });
      dijkstraMetrics = oracle.metrics;
      parity = verifyBmsspParity(bmsspResult, oracle, bound);
    }

    const paths = reconstructPaths(graph, bmsspResult, targetVertices, bound);
    const sourceByVertex = new Map<number, SnappedPin>();
    for (const s of snappedSources) {
      sourceByVertex.set(s.vertexId, s);
    }

    const assignments: RoutingAssignment[] = snappedTargets.map((target, i) => ({
      target,
      assignedSource: paths[i].reachable ? (sourceByVertex.get(paths[i].sourceVertex) ?? null) : null,
      path: paths[i],
    }));

    const voronoi = summarizeVoronoiPartition(graph, bmsspResult, bound);
    const pivotCoords: Array<[number, number]> = bmsspResult.pivotVertices
      .slice(0, 500)
      .map((v) => [graph.lats[v], graph.lngs[v]]);

    return {
      executionEngine: 'local-fallback',
      graph,
      config,
      snappedSources,
      snappedTargets,
      bmsspResult,
      dijkstraMetrics,
      bmsspMetrics: bmsspResult.metrics,
      parity,
      assignments,
      voronoi,
      pivotCoords,
      trace: bmsspResult.trace,
    };
  }

  snapPins(network: LoadedRoadNetwork, pins: readonly RoutingPin[]): SnappedPin[] {
    const out: SnappedPin[] = [];
    for (const pin of pins) {
      const snap = network.spatialIndex.findNearest(pin.lat, pin.lng);
      if (!snap) continue;
      out.push({
        ...pin,
        vertexId: snap.vertexId,
        snappedLat: snap.lat,
        snappedLng: snap.lng,
        snapDistanceMeters: snap.snapDistanceMeters,
      });
    }
    return out;
  }
}
