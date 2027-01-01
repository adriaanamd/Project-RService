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
  renderTraceEventLayer,
} from '../../../../core/routing/leaflet-overlay.util';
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
    const fleet = this.admin.fleetLocations();
    const drivers: RoutingPin[] = fleet
      .filter((loc) => loc.role === 'driver')
      .map((loc) => ({
        id: `src-${loc.userId}`,
        label: loc.fullName,
        initials: loc.initials,
        lat: loc.lat,
        lng: loc.lng,
        kind: 'source',
      }));

    if (drivers.length === 0) {
      this.seedDefaultPinsForViewport(this.activeRegion().bbox);
      this.toast.show('No live driver GPS found; placed sample sources in viewport.', 'info');
    } else {
      this.sources.set(drivers);
      const students: RoutingPin[] = fleet
        .filter((loc) => loc.role === 'student')
        .map((loc) => ({
          id: `tgt-${loc.userId}`,
          label: loc.fullName,
          initials: loc.initials,
          lat: loc.lat,
          lng: loc.lng,
          kind: 'target',
        }));
      this.targets.set(students.length > 0 ? students : this.defaultTargets(this.activeRegion().bbox));
    }
    void this.runRouting();
  }

  onClearPins(): void {
    this.sources.set([]);
    this.targets.set([]);
    this.computation.set(null);
    this.tracePlayer.load([]);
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
      if (region.id === 'rshs3-olongapo' && this.admin.fleetLocations().length > 0) {
        this.onLoadFleetPins();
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
        label: 'Stop 1',
        initials: 'T1',
        lat: bbox.south + latSpan * 0.28,
        lng: bbox.west + lngSpan * 0.44,
        kind: 'target',
      },
      {
        id: 'tgt-seed-2',
        label: 'Stop 2',
        initials: 'T2',
        lat: bbox.south + latSpan * 0.74,
        lng: bbox.west + lngSpan * 0.52,
        kind: 'target',
      },
      {
        id: 'tgt-seed-3',
        label: 'Stop 3',
        initials: 'T3',
        lat: bbox.south + latSpan * 0.35,
        lng: bbox.west + lngSpan * 0.78,
        kind: 'target',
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
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(this.map);

      this.roadLayer = L.layerGroup().addTo(this.map);
      this.routeLayer = L.layerGroup().addTo(this.map);
      this.pivotLayer = L.layerGroup().addTo(this.map);
      this.traceLayer = L.layerGroup().addTo(this.map);
      this.pinLayer = L.layerGroup().addTo(this.map);

      this.map.on('click', (ev: L.LeafletMouseEvent) => {
        const mode = this.pickMode();
        if (mode === 'none') return;
        const seq = this.customSeq++;
        if (mode === 'source') {
          this.sources.update((list) => [
            ...list,
            {
              id: `src-user-${seq}`,
              label: `Source ${list.length + 1}`,
              initials: `S${list.length + 1}`,
              lat: ev.latlng.lat,
              lng: ev.latlng.lng,
              kind: 'source',
            },
          ]);
        } else {
          this.targets.update((list) => [
            ...list,
            {
              id: `tgt-user-${seq}`,
              label: `Target ${list.length + 1}`,
              initials: `T${list.length + 1}`,
              lat: ev.latlng.lat,
              lng: ev.latlng.lng,
              kind: 'target',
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
      const icon = L.divIcon({
        className: 'rl-pin-host',
        html: `<div class="rl-pin rl-pin--target">${badge}</div>`,
        iconSize: [30, 22],
        iconAnchor: [15, 11],
      });
      L.marker([tgt.lat, tgt.lng], { icon })
        .bindTooltip(`Target: ${escapeHtml(tgt.label)}`, { direction: 'top' })
        .addTo(this.pinLayer!);
    });
  }
}
