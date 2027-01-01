import type { BoundingBox, RoadGraph } from '../bmssp/graph.types.ts';
import { SpatialGridIndex } from '../bmssp/spatial-grid.index.ts';
import { type OverpassResponse, parseOverpassToRoadGraph } from './overpass-parser.ts';
import { bboxCacheKey, buildOverpassRoadQuery, OVERPASS_MIRRORS } from './overpass-query.ts';

interface CachedNetwork {
  readonly key: string;
  readonly savedAt: number;
  readonly regionLabel: string;
  readonly mirrorUsed: string;
  readonly payload: OverpassResponse;
  readonly graph: RoadGraph;
  readonly spatialIndex: SpatialGridIndex;
}

const MAX_CACHE_ENTRIES = 6;
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes per warm Edge isolate
const USER_AGENT = 'Project-RService-Edge/1.0 (+https://github.com/adriaanamd/Project-RService)';

const cache = new Map<string, CachedNetwork>();

function putCache(entry: CachedNetwork): void {
  if (cache.has(entry.key)) {
    cache.delete(entry.key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(entry.key, entry);
}

/**
 * Fetches and caches real OpenStreetMap driveable road networks via Overpass API
 * mirrors inside the Supabase Edge Function isolate, shielding browser clients
 * from CORS/rate-limit issues and attaching a compliant OSM User-Agent header.
 */
export async function fetchOverpassRoadNetwork(
  rawBbox: BoundingBox,
  regionLabel: string,
  options?: { forceRefresh?: boolean; timeoutMs?: number },
): Promise<CachedNetwork> {
  const { query, bbox } = buildOverpassRoadQuery(rawBbox);
  const key = bboxCacheKey(bbox);
  const now = Date.now();

  if (!options?.forceRefresh) {
    const hit = cache.get(key);
    if (hit && now - hit.savedAt <= CACHE_TTL_MS) {
      cache.delete(key);
      cache.set(key, hit);
      return hit;
    }
  }

  const body = `data=${encodeURIComponent(query)}`;
  const timeoutMs = options?.timeoutMs ?? 18_000;
  let lastError = 'All Overpass API mirrors failed';

  for (const mirror of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(mirror, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': USER_AGENT,
        },
        body,
        signal: controller.signal,
      });

      if (!res.ok) {
        lastError = `${mirror} returned HTTP ${res.status}`;
        continue;
      }

      const payload = (await res.json()) as OverpassResponse;
      if (!payload?.elements?.length) {
        lastError = `${mirror} returned empty elements`;
        continue;
      }

      const graph = parseOverpassToRoadGraph(payload, {
        regionLabel,
        bbox,
        source: 'overpass',
        mirrorUsed: mirror,
      });

      if (graph.nodeCount < 2 || graph.edgeCount < 1) {
        lastError = `${mirror} returned fewer than 2 connected road intersections`;
        continue;
      }

      const entry: CachedNetwork = {
        key,
        savedAt: now,
        regionLabel,
        mirrorUsed: mirror,
        payload,
        graph,
        spatialIndex: new SpatialGridIndex(graph),
      };
      putCache(entry);
      return entry;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(lastError);
}

export function clearOverpassMemoryCache(): void {
  cache.clear();
}
