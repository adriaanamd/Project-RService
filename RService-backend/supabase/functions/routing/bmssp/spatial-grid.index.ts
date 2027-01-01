import { haversineMeters } from './geo.util.ts';
import { RoadGraph } from './graph.types.ts';

export interface NearestNodeResult {
  readonly vertexId: number;
  readonly lat: number;
  readonly lng: number;
  readonly snapDistanceMeters: number;
}

/**
 * Lightweight uniform spatial hash grid for fast nearest-road-node snapping
 * of GPS coordinates and Leaflet map clicks across arbitrary world regions.
 */
export class SpatialGridIndex {
  private readonly cells = new Map<string, number[]>();
  private readonly cellSizeDeg: number;

  constructor(
    private readonly graph: RoadGraph,
    cellSizeDeg = 0.002,
  ) {
    this.cellSizeDeg = Math.max(0.0005, cellSizeDeg);
    for (let i = 0; i < graph.nodeCount; i++) {
      const key = this.cellKey(
        Math.floor(graph.lats[i] / this.cellSizeDeg),
        Math.floor(graph.lngs[i] / this.cellSizeDeg),
      );
      let bucket = this.cells.get(key);
      if (!bucket) {
        bucket = [];
        this.cells.set(key, bucket);
      }
      bucket.push(i);
    }
  }

  /**
   * Returns the nearest graph vertex to `(lat, lng)`, expanding search rings
   * around the target cell and falling back to a full scan only if empty.
   */
  findNearest(lat: number, lng: number, maxRings = 25): NearestNodeResult | null {
    if (this.graph.nodeCount === 0) return null;

    const baseRow = Math.floor(lat / this.cellSizeDeg);
    const baseCol = Math.floor(lng / this.cellSizeDeg);

    let bestVertex = -1;
    let bestDist = Number.POSITIVE_INFINITY;
    let foundRing = -1;

    for (let ring = 0; ring <= maxRings; ring++) {
      for (let dRow = -ring; dRow <= ring; dRow++) {
        for (let dCol = -ring; dCol <= ring; dCol++) {
          if (ring > 0 && Math.abs(dRow) !== ring && Math.abs(dCol) !== ring) {
            continue;
          }
          const bucket = this.cells.get(this.cellKey(baseRow + dRow, baseCol + dCol));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const v = bucket[i];
            const d = haversineMeters(lat, lng, this.graph.lats[v], this.graph.lngs[v]);
            if (d < bestDist) {
              bestDist = d;
              bestVertex = v;
            }
          }
        }
      }

      if (bestVertex !== -1 && foundRing === -1) {
        foundRing = ring;
      }
      // Checking one extra ring guarantees boundary corners cannot beat bestDist.
      if (foundRing !== -1 && ring >= foundRing + 1) {
        break;
      }
    }

    if (bestVertex === -1) {
      for (let v = 0; v < this.graph.nodeCount; v++) {
        const d = haversineMeters(lat, lng, this.graph.lats[v], this.graph.lngs[v]);
        if (d < bestDist) {
          bestDist = d;
          bestVertex = v;
        }
      }
    }

    return {
      vertexId: bestVertex,
      lat: this.graph.lats[bestVertex],
      lng: this.graph.lngs[bestVertex],
      snapDistanceMeters: bestDist,
    };
  }

  /** Returns up to `k` nearest vertices sorted by increasing Haversine distance. */
  findKNearest(lat: number, lng: number, k: number): NearestNodeResult[] {
    if (this.graph.nodeCount === 0 || k <= 0) return [];
    const candidates: NearestNodeResult[] = [];
    for (let v = 0; v < this.graph.nodeCount; v++) {
      candidates.push({
        vertexId: v,
        lat: this.graph.lats[v],
        lng: this.graph.lngs[v],
        snapDistanceMeters: haversineMeters(lat, lng, this.graph.lats[v], this.graph.lngs[v]),
      });
    }
    candidates.sort((a, b) => a.snapDistanceMeters - b.snapDistanceMeters);
    return candidates.slice(0, k);
  }

  private cellKey(row: number, col: number): string {
    return `${row}:${col}`;
  }
}
