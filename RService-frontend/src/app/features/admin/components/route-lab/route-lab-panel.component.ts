import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import * as L from 'leaflet';
import { AdminService } from '../../../../core/services/admin.service';
import { ToastService } from '../../../../core/services/toast.service';
import { CostMetric } from '../../../../core/routing/bmssp/bmssp.types';
import { BoundingBox } from '../../../../core/routing/bmssp/graph.types';
import {
  colorForSourceIndex,
  escapeHtml,
  renderPivotsLayer,
  renderRoadNetworkLayer,
  renderRouteAssignmentsLayer,
  renderServiceAreaBorders,
  renderTraceEventLayer,
} from '../../../../core/routing/leaflet-overlay.util';
import {
  isInsideServiceArea,
  SERVICE_AREA_MAP_BOUNDS,
  SERVICE_AREA_NAME,
} from '../../../../core/routing/service-area';
import { LoadedRoadNetwork } from '../../../../core/routing/osm/road-network.service';
import {
  DEFAULT_WORLD_REGION,
  WorldRegionPreset,
} from '../../../../core/routing/osm/world-regions';
import {
  RoutingComputation,
  RoutingPin,
  RoutingService,
} from '../../../../core/routing/routing.service';
import {
  colorForStopKind,
  RoutingStop,
  STOP_KIND_META,
  TripDirection,
} from '../../../../core/routing/routing-stops';
import { TracePlaybackController } from '../../../../core/routing/trace-playback.controller';
import { RouteRegionPickerComponent } from './region-picker.component';
import { RoutingAssignmentsComponent } from './routing-assignments.component';
import {
  LayerToggles,
  MapPickMode,
  RoutingControlsComponent,
} from './routing-controls.component';
import { RoutingMetricsComponent } from './routing-metrics.component';

@Component({
  selector: 'app-admin-route-lab-panel',
  standalone: true,
  imports: [
    RouteRegionPickerComponent,
    RoutingControlsComponent,
    RoutingMetricsComponent,
    RoutingAssignmentsComponent,
  ],
  templateUrl: './route-lab-panel.component.html',
  styleUrl: './route-lab-panel.component.scss',
})
export class AdminRouteLabPanelComponent implements AfterViewInit, OnDestroy {
  @ViewChild('labMapEl') labMapEl?: ElementRef<HTMLDivElement>;

  readonly routing = inject(RoutingService);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);

  readonly tracePlayer = new TracePlaybackController();

  readonly activeRegion = signal<WorldRegionPreset>(DEFAULT_WORLD_REGION);
  readonly network = signal<LoadedRoadNetwork | null>(null);
  readonly computation = signal<RoutingComputation | null>(null);
  readonly sources = signal<RoutingPin[]>([]);
  readonly targets = signal<RoutingPin[]>([]);
  readonly savedStops = signal<RoutingStop[]>([]);
  readonly tripDirection = signal<TripDirection>('multi_stop');
  readonly pickMode = signal<MapPickMode>('source');
  readonly metric = signal<CostMetric>('distance');
  readonly useBound = signal(false);
  readonly boundValue = signal(DEFAULT_WORLD_REGION.defaultBoundMeters);
  readonly useConstantDegree = signal(false);
  readonly layers = signal<LayerToggles>({
    showRoads: true,
    showVoronoi: true,
    showPivots: true,
    showRoutes: true,
  });

  readonly sourceLegend = computed(() =>
    this.sources().map((s, idx) => ({
      ...s,
      color: colorForSourceIndex(idx),
    })),
  );

  private map: L.Map | null = null;
  private roadLayer: L.LayerGroup | null = null;
  private routeLayer: L.LayerGroup | null = null;
  private pivotLayer: L.LayerGroup | null = null;
  private traceLayer: L.LayerGroup | null = null;
  private pinLayer: L.LayerGroup | null = null;
  private customSeq = 1;

  constructor() {
    effect(() => {
      const event = this.tracePlayer.currentEvent();
      const net = this.network();
      if (this.traceLayer && net) {
        renderTraceEventLayer(this.traceLayer, net.graph, event);
      }
    });

    effect(() => {
      // Re-render Leaflet overlays whenever layers, network, pins, or computation change.
      this.layers();
      this.sources();
      this.targets();
      this.network();
      this.computation();
      this.redrawMapLayers();
    });
  }

  ngAfterViewInit(): void {
    this.initMap();
    void this.loadRegionAndRun(this.activeRegion());
  }

  ngOnDestroy(): void {
    this.tracePlayer.destroy();
    this.routing.cancelNetworkLoad();
    this.map?.remove();
    this.map = null;
  }

  async onSelectRegion(region: WorldRegionPreset): Promise<void> {
    this.activeRegion.set(region);
    this.boundValue.set(
      this.metric() === 'distance' ? region.defaultBoundMeters : 180,
    );
    this.map?.setView([region.center.lat, region.center.lng], region.zoom, { animate: true });
    await this.loadRegionAndRun(region);
  }

  async onLoadViewport(): Promise<void> {
    if (!this.map) return;
    const bounds = this.map.getBounds();
    const bbox: BoundingBox = {
      south: bounds.getSouth(),
      west: bounds.getWest(),
      north: bounds.getNorth(),
      east: bounds.getEast(),
    };
    try {
      const net = await this.routing.loadViewport(bbox, 'Custom World Viewport');
      this.network.set(net);
      this.seedDefaultPinsForViewport(bbox);
      await this.runRouting();
      this.toast.show(
        `Loaded ${net.graph.nodeCount.toLocaleString()} real OSM road intersections`,
        'success',
      );
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.toast.show(
          err instanceof Error ? err.message : 'Unable to load viewport roads',
          'error',
        );
      }
    }
  }

  onMetricChange(metric: CostMetric): void {
    this.metric.set(metric);
    this.boundValue.set(metric === 'distance' ? this.activeRegion().defaultBoundMeters : 180);
  }

  onLoadFleetPins(): void {
    const region = this.activeRegion();
    const stops = this.mergeFleetIntoStops(region.id);
    this.savedStops.set(stops);
    const shuttles = this.liveShuttlePins();
    const { sources, targets } = this.routing.buildTripPins(
      this.tripDirection(),
      shuttles,
      stops,
    );

    if (sources.length === 0) {
      this.seedDefaultPinsForViewport(region.bbox);
      this.toast.show('No live driver GPS found; placed sample sources in viewport.', 'info');
    } else {
      this.sources.set(sources);
      this.targets.set(targets.length > 0 ? targets : this.defaultTargets(region.bbox));
    }
    void this.runRouting();
  }

  onTripDirectionChange(direction: TripDirection): void {
    this.tripDirection.set(direction);
    const stops = this.savedStops();
    if (stops.length === 0) return;
    const { sources, targets } = this.routing.buildTripPins(
      direction,
      this.liveShuttlePins(),
      stops,
    );
    this.sources.set(sources);
    this.targets.set(targets);
    void this.runRouting();
  }

  onRemoveTarget(targetId: string): void {
    this.targets.update((list) => list.filter((t) => t.id !== targetId));
    this.savedStops.update((list) => {
      const next = list.filter((s) => s.id !== targetId);
      this.routing.persistCustomStops(next);
      return next;
    });
    void this.runRouting();
  }

  onClearPins(): void {
    this.sources.set([]);
    this.targets.set([]);
    this.computation.set(null);
    this.tracePlayer.load([]);
  }

  private liveShuttlePins(): RoutingPin[] {
    if (this.activeRegion().id !== 'rshs3-olongapo') return [];
    return this.admin
      .fleetLocations()
      .filter((loc) => loc.role === 'driver')
      .map((loc) => ({
        id: `src-${loc.userId}`,
        label: loc.fullName,
        initials: loc.initials,
        lat: loc.lat,
        lng: loc.lng,
        kind: 'source' as const,
        stopKind: 'shuttle' as const,
      }));
  }

  private mergeFleetIntoStops(regionId: string): RoutingStop[] {
    const base = this.routing.getStopsForRegion(regionId);
    if (regionId !== 'rshs3-olongapo') return base;
    const liveStudents: RoutingStop[] = this.admin
      .fleetLocations()
      .filter((loc) => loc.role === 'student')
      .filter(
        (loc) =>
          !base.some(
            (s) => Math.abs(s.lat - loc.lat) < 0.0002 && Math.abs(s.lng - loc.lng) < 0.0002,
          ),
      )
      .map((loc) => ({
        id: `stop-live-home-${loc.userId}`,
        regionId,
        label: `${loc.fullName} (Home)`,
        initials: loc.initials,
        kind: 'student_home' as const,
        lat: loc.lat,
        lng: loc.lng,
      }));
    return [...base, ...liveStudents];
  }

  async runRouting(): Promise<void> {
    const net = this.network();
    if (!net || this.sources().length === 0) return;
    try {
      const comp = await this.routing.computeMultiSourceRoutes(
        net,
        this.sources(),
        this.targets(),
        {
          metric: this.metric(),
          bound: this.useBound() ? this.boundValue() : null,
          useConstantDegree: this.useConstantDegree(),
          tripDirection: this.tripDirection(),
          recordTrace: true,
          compareWithDijkstra: true,
          maxTraceEvents: 400,
        },
      );
      this.computation.set(comp);
      this.tracePlayer.load(comp.trace);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'BMSSP computation failed', 'error');
    }
  }

  private async loadRegionAndRun(region: WorldRegionPreset): Promise<void> {
    try {
      const net = await this.routing.loadRegion(region);
      this.network.set(net);
      const stops = this.mergeFleetIntoStops(region.id);
      this.savedStops.set(stops);
      if (stops.length > 0) {
        const { sources, targets } = this.routing.buildTripPins(
          this.tripDirection(),
          this.liveShuttlePins(),
          stops,
        );
        this.sources.set(sources);
        this.targets.set(targets);
        await this.runRouting();
      } else {
        this.seedDefaultPinsForViewport(region.bbox);
        await this.runRouting();
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        this.toast.show(
          err instanceof Error ? err.message : 'Failed to load region road network',
          'error',
        );
      }
    }
  }

  private seedDefaultPinsForViewport(bbox: BoundingBox): void {
    const latSpan = bbox.north - bbox.south;
    const lngSpan = bbox.east - bbox.west;
    const sLat = bbox.south;
    const wLng = bbox.west;
    this.sources.set([
      {
        id: `src-seed-1`,
        label: 'Source A',
        initials: 'S1',
        lat: sLat + latSpan * 0.48,
        lng: wLng + lngSpan * 0.3,
        kind: 'source',
      },
      {
        id: `src-seed-2`,
        label: 'Source B',
        initials: 'S2',
        lat: sLat + latSpan * 0.56,
        lng: wLng + lngSpan * 0.72,
        kind: 'source',
      },
    ]);
    this.targets.set(this.defaultTargets(bbox));
  }

  private defaultTargets(bbox: BoundingBox): RoutingPin[] {
    const latSpan = bbox.north - bbox.south;
    const lngSpan = bbox.east - bbox.west;
    return [
      {
        id: 'tgt-seed-1',
        label: 'Pickup Zone 1',
        initials: 'P1',
        lat: bbox.south + latSpan * 0.28,
        lng: bbox.west + lngSpan * 0.44,
        kind: 'target',
        stopKind: 'pickup_zone',
      },
      {
        id: 'tgt-seed-2',
        label: 'Student Home 1',
        initials: 'H1',
        lat: bbox.south + latSpan * 0.74,
        lng: bbox.west + lngSpan * 0.52,
        kind: 'target',
        stopKind: 'student_home',
      },
      {
        id: 'tgt-seed-3',
        label: 'Drop-off Zone 1',
        initials: 'D1',
        lat: bbox.south + latSpan * 0.35,
        lng: bbox.west + lngSpan * 0.78,
        kind: 'target',
        stopKind: 'dropoff_zone',
      },
    ];
  }

  private initMap(): void {
    if (!this.labMapEl?.nativeElement || typeof window === 'undefined') return;
    try {
      const center = this.activeRegion().center;
      this.map = L.map(this.labMapEl.nativeElement, {
        center: [center.lat, center.lng],
        zoom: this.activeRegion().zoom,
        minZoom: 9,
        maxBounds: SERVICE_AREA_MAP_BOUNDS,
        maxBoundsViscosity: 0.9,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(this.map);

      const borderLayer = L.layerGroup().addTo(this.map);
      renderServiceAreaBorders(borderLayer);

      this.roadLayer = L.layerGroup().addTo(this.map);
      this.routeLayer = L.layerGroup().addTo(this.map);
      this.pivotLayer = L.layerGroup().addTo(this.map);
      this.traceLayer = L.layerGroup().addTo(this.map);
      this.pinLayer = L.layerGroup().addTo(this.map);

      this.map.on('click', (ev: L.LeafletMouseEvent) => {
        const mode = this.pickMode();
        if (mode === 'none') return;
        if (!isInsideServiceArea(ev.latlng.lat, ev.latlng.lng)) {
          this.toast.show(
            `Stops must be inside ${SERVICE_AREA_NAME}.`,
            'warning',
          );
          return;
        }
        const seq = this.customSeq++;
        if (mode === 'source') {
          this.sources.update((list) => [
            ...list,
            {
              id: `src-user-${seq}`,
              label: `Shuttle ${list.length + 1}`,
              initials: `S${list.length + 1}`,
              lat: ev.latlng.lat,
              lng: ev.latlng.lng,
              kind: 'source',
              stopKind: 'shuttle',
            },
          ]);
        } else {
          const meta = STOP_KIND_META[mode];
          const count = this.targets().filter((t) => t.stopKind === mode).length + 1;
          const newStop: RoutingStop = {
            id: `stop-custom-${mode}-${seq}`,
            regionId: this.activeRegion().id,
            label: `${meta.label} ${count}`,
            initials: `${meta.badgePrefix}${count}`,
            kind: mode,
            lat: ev.latlng.lat,
            lng: ev.latlng.lng,
            isCustom: true,
          };
          this.savedStops.update((list) => {
            const next = [...list, newStop];
            this.routing.persistCustomStops(next);
            return next;
          });
          this.targets.update((list) => [
            ...list,
            {
              id: newStop.id,
              label: newStop.label,
              initials: newStop.initials,
              lat: newStop.lat,
              lng: newStop.lng,
              kind: 'target',
              stopKind: mode,
            },
          ]);
        }
        void this.runRouting();
      });

      this.redrawMapLayers();
    } catch {
      // Graceful fallback for jsdom test environments without canvas.
    }
  }

  private redrawMapLayers(): void {
    const net = this.network();
    const comp = this.computation();
    const layerState = this.layers();

    if (!this.roadLayer || !this.routeLayer || !this.pivotLayer || !this.pinLayer) return;

    const sourceColorByVertex = new Map<number, string>();
    if (comp) {
      comp.snappedSources.forEach((s, idx) => {
        sourceColorByVertex.set(s.vertexId, colorForSourceIndex(idx));
      });
    }

    if (net && layerState.showRoads) {
      renderRoadNetworkLayer(this.roadLayer, net.graph, {
        bmsspResult: comp?.bmsspResult ?? null,
        sourceColorByVertex,
        showVoronoi: layerState.showVoronoi && Boolean(comp?.bmsspResult),
        bound: comp?.config.bound ?? Number.POSITIVE_INFINITY,
      });
    } else {
      this.roadLayer.clearLayers();
    }

    if (comp && layerState.showRoutes) {
      renderRouteAssignmentsLayer(this.routeLayer, comp.assignments, sourceColorByVertex);
    } else {
      this.routeLayer.clearLayers();
    }

    if (comp && layerState.showPivots) {
      renderPivotsLayer(this.pivotLayer, comp.pivotCoords);
    } else {
      this.pivotLayer.clearLayers();
    }

    this.pinLayer.clearLayers();
    this.sources().forEach((src, idx) => {
      const color = colorForSourceIndex(idx);
      const badge = escapeHtml(src.initials || `S${idx + 1}`);
      const icon = L.divIcon({
        className: 'rl-pin-host',
        html: `<div class="rl-pin rl-pin--source" style="background:${color}">${badge}</div>`,
        iconSize: [34, 24],
        iconAnchor: [17, 12],
      });
      L.marker([src.lat, src.lng], { icon })
        .bindTooltip(`Source: ${escapeHtml(src.label)}`, { direction: 'top' })
        .addTo(this.pinLayer!);
    });

    this.targets().forEach((tgt, idx) => {
      const badge = escapeHtml(tgt.initials || `T${idx + 1}`);
      const color = colorForStopKind(tgt.stopKind);
      const kindLabel = tgt.stopKind ? STOP_KIND_META[tgt.stopKind].label : 'Target';
      const icon = L.divIcon({
        className: 'rl-pin-host',
        html: `<div class="rl-pin rl-pin--target" style="background:${color}">${badge}</div>`,
        iconSize: [30, 22],
        iconAnchor: [15, 11],
      });
      L.marker([tgt.lat, tgt.lng], { icon })
        .bindTooltip(`${escapeHtml(kindLabel)}: ${escapeHtml(tgt.label)}`, { direction: 'top' })
        .addTo(this.pinLayer!);
    });
  }
}
