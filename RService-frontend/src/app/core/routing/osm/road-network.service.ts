import { Injectable, inject, signal } from '@angular/core';
import { BoundingBox, RoadGraph } from '../bmssp/graph.types';
import { SpatialGridIndex } from '../bmssp/spatial-grid.index';
import { ApiClientService } from '../../services/api-client.service';
import { OverpassResponse, parseOverpassToRoadGraph } from './overpass-parser';
import {
  bboxCacheKey,
  buildOverpassRoadQuery,
  DEFAULT_OVERPASS_ATTRIBUTION,
  OVERPASS_MIRRORS,
} from './overpass-query';
import { RoadGraphCache } from './road-graph-cache';
import { DEFAULT_WORLD_REGION, WorldRegionPreset } from './world-regions';
import { clampBboxToServiceArea, SERVICE_AREA_NAME } from '../service-area';

export interface LoadedRoadNetwork {
  readonly graph: RoadGraph;
  readonly spatialIndex: SpatialGridIndex;
  readonly cacheHit: boolean;
  readonly usedFallbackSnapshot: boolean;
  readonly backendSource: 'edge-function' | 'overpass-direct' | 'bundled-snapshot';
  readonly notice?: string;
}

@Injectable({ providedIn: 'root' })
export class RoadNetworkService {
  private readonly api = inject(ApiClientService);
  private readonly cache = new RoadGraphCache();

  readonly loading = signal(false);
  readonly lastError = signal<string | null>(null);
  readonly activeNetwork = signal<LoadedRoadNetwork | null>(null);

  private activeController: AbortController | null = null;

  /**
   * Loads the real OpenStreetMap road network for any preset region worldwide.
   * When `VITE_API_BASE_URL` is configured, fetches through the Supabase
   * `routing` Edge Function first; otherwise uses Overpass API mirrors with
   * automatic IndexedDB caching and the bundled RSHS III OSM snapshot fallback.
   */
  async loadRegion(preset: WorldRegionPreset): Promise<LoadedRoadNetwork> {
    return this.loadBoundingBox(preset.bbox, preset.label, {
      bundledSnapshotPath: preset.bundledSnapshotPath,
      preferSnapshotFirst: Boolean(preset.bundledSnapshotPath),
    });
  }

  async loadBoundingBox(
    rawBbox: BoundingBox,
    regionLabel: string,
    options?: {
      bundledSnapshotPath?: string;
      preferSnapshotFirst?: boolean;
      forceRefresh?: boolean;
    },
  ): Promise<LoadedRoadNetwork> {
    this.activeController?.abort();
    const controller = new AbortController();
    this.activeController = controller;

    this.loading.set(true);
    this.lastError.set(null);

    try {
      const boundedBbox = clampBboxToServiceArea(rawBbox);
      if (!boundedBbox) {
        throw new Error(`Viewport is outside the ${SERVICE_AREA_NAME} service boundary.`);
      }
      const { query, bbox } = buildOverpassRoadQuery(boundedBbox);
      const cacheKey = bboxCacheKey(bbox);

      if (!options?.forceRefresh && options?.preferSnapshotFirst && options.bundledSnapshotPath) {
        const snapshot = await this.tryLoadBundledSnapshot(
          options.bundledSnapshotPath,
          regionLabel,
          bbox,
          controller.signal,
        );
        if (snapshot) {
          this.activeNetwork.set(snapshot);
          return snapshot;
        }
      }

      if (!options?.forceRefresh) {
        const cached = await this.cache.get(cacheKey);
        if (cached) {
          const graph = parseOverpassToRoadGraph(cached.payload, {
            regionLabel: cached.regionLabel || regionLabel,
            bbox,
            source: 'overpass',
            mirrorUsed: cached.mirrorUsed,
          });
          const loaded: LoadedRoadNetwork = {
            graph,
            spatialIndex: new SpatialGridIndex(graph),
            cacheHit: true,
            usedFallbackSnapshot: false,
            backendSource: 'overpass-direct',
          };
          this.activeNetwork.set(loaded);
          return loaded;
        }
      }

      // Prefer the authoritative Supabase Edge Function backend when configured.
      if (this.api.isConfigured() && this.api.session()) {
        try {
          const params = new URLSearchParams({
            south: bbox.south.toFixed(5),
            west: bbox.west.toFixed(5),
            north: bbox.north.toFixed(5),
            east: bbox.east.toFixed(5),
            label: regionLabel,
          });
          const edgeRes = await this.api.request<{
            payload: OverpassResponse;
            mirrorUsed?: string;
            regionLabel?: string;
          }>(`routing/network?${params.toString()}`);

          if (edgeRes?.payload?.elements?.length) {
            await this.cache.set(
              cacheKey,
              edgeRes.payload,
              edgeRes.regionLabel ?? regionLabel,
              edgeRes.mirrorUsed ?? 'edge-function',
            );
            const graph = parseOverpassToRoadGraph(edgeRes.payload, {
              regionLabel: edgeRes.regionLabel ?? regionLabel,
              bbox,
              source: 'overpass',
              mirrorUsed: edgeRes.mirrorUsed ?? 'routing Edge Function',
            });
            const loaded: LoadedRoadNetwork = {
              graph,
              spatialIndex: new SpatialGridIndex(graph),
              cacheHit: false,
              usedFallbackSnapshot: false,
              backendSource: 'edge-function',
            };
            this.activeNetwork.set(loaded);
            return loaded;
          }
        } catch {
          // Fall through to direct Overpass mirror failover or snapshot fallback.
        }
      }

      const live = await this.fetchFromOverpassMirrors(
        query,
        regionLabel,
        bbox,
        cacheKey,
        controller.signal,
      );
      if (live) {
        this.activeNetwork.set(live);
        return live;
      }

      const fallbackPath =
        options?.bundledSnapshotPath ?? DEFAULT_WORLD_REGION.bundledSnapshotPath;
      if (fallbackPath) {
        const snapshot = await this.tryLoadBundledSnapshot(
          fallbackPath,
          `${DEFAULT_WORLD_REGION.label} (offline OSM snapshot)`,
          DEFAULT_WORLD_REGION.bbox,
          controller.signal,
          'Live Overpass API unreachable; loaded bundled real OpenStreetMap snapshot.',
        );
        if (snapshot) {
          this.activeNetwork.set(snapshot);
          return snapshot;
        }
      }

      throw new Error('Unable to load real OpenStreetMap road data for this viewport.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Road network load failed';
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.lastError.set(msg);
      }
      throw err;
    } finally {
      if (this.activeController === controller) {
        this.loading.set(false);
        this.activeController = null;
      }
    }
  }

  cancelPending(): void {
    this.activeController?.abort();
    this.activeController = null;
    this.loading.set(false);
  }

  private async fetchFromOverpassMirrors(
    query: string,
    regionLabel: string,
    bbox: BoundingBox,
    cacheKey: string,
    signal: AbortSignal,
  ): Promise<LoadedRoadNetwork | null> {
    if (typeof fetch === 'undefined') return null;

    const body = `data=${encodeURIComponent(query)}`;
    for (const mirror of OVERPASS_MIRRORS) {
      if (signal.aborted) {
        throw new DOMException('Road network request aborted', 'AbortError');
      }
      try {
        const res = await fetch(mirror, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            Accept: 'application/json',
          },
          body,
          signal,
        });
        if (!res.ok) continue;

        const payload = (await res.json()) as OverpassResponse;
        if (!payload?.elements?.length) continue;

        const graph = parseOverpassToRoadGraph(payload, {
          regionLabel,
          bbox,
          source: 'overpass',
          mirrorUsed: mirror,
        });
        if (graph.nodeCount < 2 || graph.edgeCount < 1) continue;

        await this.cache.set(cacheKey, payload, regionLabel, mirror);
        return {
          graph,
          spatialIndex: new SpatialGridIndex(graph),
          cacheHit: false,
          usedFallbackSnapshot: false,
          backendSource: 'overpass-direct',
          notice: `Loaded ${graph.nodeCount.toLocaleString()} real OSM intersections · ${DEFAULT_OVERPASS_ATTRIBUTION}`,
        };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          throw err;
        }
      }
    }
    return null;
  }

  private async tryLoadBundledSnapshot(
    path: string,
    regionLabel: string,
    bbox: BoundingBox,
    signal: AbortSignal,
    notice?: string,
  ): Promise<LoadedRoadNetwork | null> {
    if (typeof fetch === 'undefined') return null;
    try {
      const res = await fetch(path, { signal });
      if (!res.ok) return null;
      const payload = (await res.json()) as OverpassResponse;
      if (!payload?.elements?.length) return null;

      const graph = parseOverpassToRoadGraph(payload, {
        regionLabel,
        bbox,
        source: 'snapshot',
        mirrorUsed: 'bundled-osm-snapshot',
      });
      if (graph.nodeCount < 2) return null;

      return {
        graph,
        spatialIndex: new SpatialGridIndex(graph),
        cacheHit: true,
        usedFallbackSnapshot: true,
        backendSource: 'bundled-snapshot',
        notice:
          notice ??
          `Loaded real OpenStreetMap snapshot (${graph.nodeCount.toLocaleString()} intersections). Pan anywhere and click Load Roads Here for live global data.`,
      };
    } catch {
      return null;
    }
  }
}
