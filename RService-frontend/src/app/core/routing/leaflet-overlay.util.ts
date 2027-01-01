import * as L from 'leaflet';
import { BmsspResult, BmsspTraceEvent, RouteOption } from './bmssp/bmssp.types';
import { formatDistance, formatDuration } from './bmssp/geo.util';
import { RoadGraph } from './bmssp/graph.types';
import { RoutingAssignment } from './routing.service';
import { SERVICE_AREA_POLYGONS } from './service-area';

export const VORONOI_PALETTE: readonly string[] = [
  '#0f766e', // RService teal
  '#d97706', // Amber
  '#2563eb', // Cobalt
  '#c026d3', // Magenta
  '#16a34a', // Emerald
  '#dc2626', // Crimson
  '#7c3aed', // Violet
  '#0891b2', // Cyan
];

export function colorForSourceIndex(index: number): string {
  return VORONOI_PALETTE[((index % VORONOI_PALETTE.length) + VORONOI_PALETTE.length) % VORONOI_PALETTE.length];
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders the underlying directed OSM road network edges softly onto a Leaflet
 * layer group, capping drawn polylines safely to keep interactive pan/zoom crisp.
 */
export function renderRoadNetworkLayer(
  layer: L.LayerGroup,
  graph: RoadGraph,
  options?: {
    bmsspResult?: BmsspResult | null;
    sourceColorByVertex?: ReadonlyMap<number, string>;
    showVoronoi?: boolean;
    bound?: number;
    maxSegments?: number;
  },
): void {
  layer.clearLayers();
  const maxSegments = options?.maxSegments ?? 2600;
  const bound = options?.bound ?? Number.POSITIVE_INFINITY;
  const drawnUndirected = new Set<string>();
  let drawn = 0;

  for (let e = 0; e < graph.edgeCount && drawn < maxSegments; e++) {
    const u = graph.from[e];
    const v = graph.to[e];
    const pairKey = u < v ? `${u}:${v}` : `${v}:${u}`;
    const result = options?.bmsspResult;

    // Deduplicate bidirectional visual overlap unless Voronoi coloring distinguishes them.
    if (!options?.showVoronoi && drawnUndirected.has(pairKey)) continue;
    drawnUndirected.add(pairKey);

    let color = '#4c6572';
    let weight = 1.6;
    let opacity = 0.42;

    if (options?.showVoronoi && result) {
      const du = result.dist[u];
      const dv = result.dist[v];
      const bestDist = Math.min(du, dv);
      const src = du <= dv ? result.sourceOf[u] : result.sourceOf[v];
      if (Number.isFinite(bestDist) && bestDist < bound && src !== -1) {
        color = options.sourceColorByVertex?.get(src) ?? '#0f766e';
        weight = 2.6;
        opacity = 0.72;
      } else {
        color = '#94a3b8';
        weight = 1.2;
        opacity = 0.25;
      }
    }

    const latlngs = graph.edgeMeta[e].geometry.map((pt) => [pt[0], pt[1]] as [number, number]);
    L.polyline(latlngs, {
      color,
      weight,
      opacity,
      interactive: false,
    }).addTo(layer);
    drawn++;
  }
}

/** Draws bold shortest-path polylines connecting each target to its winning BMSSP source. */
export function renderRouteAssignmentsLayer(
  layer: L.LayerGroup,
  assignments: readonly RoutingAssignment[],
  sourceColorByVertex: ReadonlyMap<number, string>,
): void {
  layer.clearLayers();
  for (const item of assignments) {
    if (!item.path.reachable || item.path.coordinates.length < 2) continue;
    const color = sourceColorByVertex.get(item.path.sourceVertex) ?? '#0f766e';

    // White halo underlay improves contrast on OpenStreetMap tiles.
    L.polyline(item.path.coordinates, {
      color: '#ffffff',
      weight: 7,
      opacity: 0.85,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(layer);

    L.polyline(item.path.coordinates, {
      color,
      weight: 4,
      opacity: 0.96,
      lineCap: 'round',
      lineJoin: 'round',
    })
      .bindTooltip(
        `${escapeHtml(item.assignedSource?.label ?? 'Source')} → ${escapeHtml(item.target.label)} · ${Math.round(item.path.distanceMeters)} m`,
        { sticky: true },
      )
      .addTo(layer);
  }
}

/** Renders selected BMSSP pivot intersections (from Algorithm 1 FindPivots). */
export function renderPivotsLayer(
  layer: L.LayerGroup,
  pivotCoords: ReadonlyArray<readonly [number, number]>,
): void {
  layer.clearLayers();
  for (const [lat, lng] of pivotCoords) {
    L.circleMarker([lat, lng], {
      radius: 4.5,
      color: '#7c2d12',
      weight: 1.5,
      fillColor: '#facc15',
      fillOpacity: 0.95,
      interactive: false,
    }).addTo(layer);
  }
}

/** Highlights vertices involved in the active trace playback step. */
export function renderTraceEventLayer(
  layer: L.LayerGroup,
  graph: RoadGraph,
  event: BmsspTraceEvent | null,
): void {
  layer.clearLayers();
  if (!event) return;

  const colorByType: Record<BmsspTraceEvent['type'], string> = {
    find_pivots: '#eab308',
    base_case: '#06b6d4',
    pull: '#3b82f6',
    batch_prepend: '#a855f7',
    relax: '#f97316',
    complete: '#22c55e',
  };
  const fill = colorByType[event.type];

  const verts = event.vertices.slice(0, 180);
  for (const v of verts) {
    if (v < 0 || v >= graph.nodeCount) continue;
    L.circleMarker([graph.lats[v], graph.lngs[v]], {
      radius: event.type === 'pull' ? 6.5 : 4.5,
      color: '#0f172a',
      weight: 1,
      fillColor: fill,
      fillOpacity: 0.88,
      interactive: false,
    }).addTo(layer);
  }

    if (event.pivots?.length) {
    for (const p of event.pivots.slice(0, 80)) {
      if (p < 0 || p >= graph.nodeCount) continue;
      L.circleMarker([graph.lats[p], graph.lngs[p]], {
        radius: 7.5,
        color: '#b45309',
        weight: 2,
        fillColor: '#fef08a',
        fillOpacity: 0.95,
        interactive: false,
      }).addTo(layer);
    }
  }
}

const PROVINCE_BORDER_COLORS: Record<string, string> = {
  Bataan: '#0f766e',
  Zambales: '#1d4ed8',
  Pampanga: '#b45309',
};

/**
 * Draws clickable Waze / Google Maps-style selectable route alternatives onto a
 * Leaflet layer group. Unselected alternates sit beneath as soft dashed paths;
 * the active chosen route sits boldly on top with a crisp white casing halo.
 */
export function renderSelectableRouteAlternatives(
  layer: L.LayerGroup,
  options: readonly RouteOption[],
  selectedOptionId: string | null,
  onSelect: (optionId: string) => void,
): void {
  layer.clearLayers();
  if (options.length === 0) return;

  const activeId = selectedOptionId ?? options[0].id;
  // Draw unselected alternatives first so the chosen route always stays visually on top.
  const ordered = [
    ...options.filter((o) => o.id !== activeId),
    ...options.filter((o) => o.id === activeId),
  ];

  for (const opt of ordered) {
    if (opt.coordinates.length < 2) continue;
    const isSelected = opt.id === activeId;
    const tooltip = `${escapeHtml(opt.badges.join(' · '))} · ${formatDuration(opt.durationSeconds)} · ${formatDistance(opt.distanceMeters)} via ${escapeHtml(opt.viaRoad)}${isSelected ? ' (Selected)' : ' — Click to select'}`;

    if (isSelected) {
      L.polyline(opt.coordinates, {
        color: '#ffffff',
        weight: 10,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);

      L.polyline(opt.coordinates, {
        color: opt.color || '#0284c7',
        weight: 6,
        opacity: 0.98,
        lineCap: 'round',
        lineJoin: 'round',
      })
        .bindTooltip(tooltip, { sticky: true })
        .addTo(layer);
    } else {
      const hitLine = L.polyline(opt.coordinates, {
        color: '#64748b',
        weight: 5,
        opacity: 0.62,
        dashArray: '8 6',
        lineCap: 'round',
        lineJoin: 'round',
      }).bindTooltip(tooltip, { sticky: true });
      hitLine.on('click', () => onSelect(opt.id));
      hitLine.addTo(layer);
    }
  }
}

/**
 * Draws the official OpenStreetMap administrative borders of Bataan, Zambales
 * (including the Olongapo HUC enclave), and Pampanga onto a Leaflet layer group.
 */
export function renderServiceAreaBorders(layer: L.LayerGroup): void {
  layer.clearLayers();
  for (const poly of SERVICE_AREA_POLYGONS) {
    const color = PROVINCE_BORDER_COLORS[poly.provinceGroup] ?? '#205873';
    for (const ring of poly.rings) {
      L.polygon(
        ring.map(([lat, lng]) => [lat, lng] as [number, number]),
        {
          color,
          weight: poly.name === 'Olongapo' ? 1.8 : 2.4,
          opacity: 0.85,
          dashArray: poly.name === 'Olongapo' ? '4 4' : '8 5',
          fillColor: color,
          fillOpacity: 0.03,
          interactive: false,
        },
      )
        .bindTooltip(
          poly.name === 'Olongapo'
            ? 'Olongapo City (Zambales area)'
            : `${poly.name} Province`,
          { sticky: true },
        )
        .addTo(layer);
    }
  }
}
