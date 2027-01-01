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
import { RouterLink } from '@angular/router';
import * as L from 'leaflet';
import { environment } from '../../../environments/environment';
import { LiveLocation } from '../../core/models/location.model';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { formatFreshness } from '../../core/utils/initials.util';
import { formatDistance, formatDuration } from '../../core/routing/bmssp/geo.util';
import { BoundingBox } from '../../core/routing/bmssp/graph.types';
import {
  colorForSourceIndex,
  escapeHtml,
  renderRoadNetworkLayer,
  renderRouteAssignmentsLayer,
} from '../../core/routing/leaflet-overlay.util';
import {
  colorForStopKind,
  formatStopKindLabel,
  TripDirection,
} from '../../core/routing/routing-stops';
import {
  RoutingComputation,
  RoutingPin,
  RoutingService,
} from '../../core/routing/routing.service';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './map.component.html',
  styleUrl: './map.component.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLDivElement>;

  readonly auth = inject(AuthService);
  readonly locationService = inject(LocationService);
  readonly routing = inject(RoutingService);

  readonly isFullscreen = signal(false);
  readonly selectedMarker = signal<LiveLocation | null>(null);
  readonly routingDrawerOpen = signal(false);
  readonly tripDirection = signal<TripDirection>('multi_stop');
  readonly activeComputation = signal<RoutingComputation | null>(null);
  readonly formatDist = formatDistance;
  readonly formatDur = formatDuration;
  readonly stopLabel = formatStopKindLabel;
  readonly stopColor = colorForStopKind;

  readonly locationsWithFreshness = computed(() => {
    const now = this.locationService.nowTick();
    return this.locationService.visibleLocations().map((loc) => ({
      ...loc,
      freshness: formatFreshness(loc.updatedAt, now),
    }));
  });

  private map: L.Map | null = null;
  private markerLayer: L.LayerGroup | null = null;
  private routeOverlayLayer: L.LayerGroup | null = null;
  private roadOverlayLayer: L.LayerGroup | null = null;
  private stopOverlayLayer: L.LayerGroup | null = null;

  constructor() {
    effect(() => {
      const items = this.locationsWithFreshness();
      if (this.map && this.markerLayer) {
        this.renderLeafletMarkers(items);
      }
    });
  }

  ngAfterViewInit(): void {
    this.initLeafletMap();
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  toggleFullscreen(): void {
    this.isFullscreen.update((v) => !v);
    setTimeout(() => this.map?.invalidateSize(), 180);
  }

  async toggleSharing(): Promise<void> {
    await this.locationService.toggleSharing(!this.locationService.isSharing());
  }

  centerOnRshs(): void {
    this.map?.setView([environment.rshs3Center.lat, environment.rshs3Center.lng], 15);
  }

  toggleRoutingDrawer(): void {
    const next = !this.routingDrawerOpen();
    this.routingDrawerOpen.set(next);
    if (next && !this.activeComputation()) {
      void this.runBmsspOverlay();
    } else if (!next) {
      this.roadOverlayLayer?.clearLayers();
      this.routeOverlayLayer?.clearLayers();
      this.stopOverlayLayer?.clearLayers();
    }
  }

  setTripDirection(direction: TripDirection): void {
    this.tripDirection.set(direction);
    if (this.routingDrawerOpen()) {
      void this.runBmsspOverlay();
    }
  }

  async runBmsspOverlay(useViewport = false): Promise<void> {
    try {
      const network =
        useViewport && this.map
          ? await this.routing.loadViewport(this.currentMapBbox(), 'Live Map Viewport')
          : await this.routing.ensureDefaultNetwork();

      const visible = this.locationService.visibleLocations();
      const shuttles: RoutingPin[] = visible
        .filter((l) => l.role === 'driver')
        .map((l) => ({
          id: `drv-${l.userId}`,
          label: l.fullName,
          initials: l.initials,
          lat: l.lat,
          lng: l.lng,
          kind: 'source' as const,
          stopKind: 'shuttle' as const,
        }));

      const savedStops = this.routing.getStopsForRegion('rshs3-olongapo');
      const liveStudentHomes = visible
        .filter((l) => l.role !== 'driver')
        .filter(
          (l) =>
            !savedStops.some(
              (s) => Math.abs(s.lat - l.lat) < 0.0002 && Math.abs(s.lng - l.lng) < 0.0002,
            ),
        )
        .map((l) => ({
          id: `stop-live-home-${l.userId}`,
          regionId: 'rshs3-olongapo',
          label: `${l.fullName} (Home)`,
          initials: l.initials,
          kind: 'student_home' as const,
          lat: l.lat,
          lng: l.lng,
        }));

      const allStops = [...savedStops, ...liveStudentHomes];
      const { sources, targets } = this.routing.buildTripPins(
        this.tripDirection(),
        shuttles,
        allStops,
      );

      const comp = await this.routing.computeMultiSourceRoutes(network, sources, targets, {
        metric: 'distance',
        bound: null,
        useConstantDegree: false,
        tripDirection: this.tripDirection(),
        recordTrace: false,
        compareWithDijkstra: true,
      });

      this.activeComputation.set(comp);
      this.renderBmsspOverlays(comp);
    } catch {
      // Keep map resilient if offline or Overpass API is unreachable.
    }
  }

  private currentMapBbox(): BoundingBox {
    const b = this.map!.getBounds();
    return {
      south: b.getSouth(),
      west: b.getWest(),
      north: b.getNorth(),
      east: b.getEast(),
    };
  }

  private renderBmsspOverlays(comp: RoutingComputation): void {
    if (!this.roadOverlayLayer || !this.routeOverlayLayer) return;
    const colorMap = new Map<number, string>();
    comp.snappedSources.forEach((s, idx) => colorMap.set(s.vertexId, colorForSourceIndex(idx)));

    renderRoadNetworkLayer(this.roadOverlayLayer, comp.graph, {
      bmsspResult: comp.bmsspResult,
      sourceColorByVertex: colorMap,
      showVoronoi: true,
      maxSegments: 1400,
    });
    renderRouteAssignmentsLayer(this.routeOverlayLayer, comp.assignments, colorMap);

    if (this.stopOverlayLayer) {
      this.stopOverlayLayer.clearLayers();
      for (const t of comp.snappedTargets) {
        const badge = escapeHtml(t.initials || 'ST');
        const bg = colorForStopKind(t.stopKind);
        const icon = L.divIcon({
          className: 'rs-stop-host',
          html: `<div class="rs-stop-badge" style="background:${bg}">${badge}</div>`,
          iconSize: [28, 20],
          iconAnchor: [14, 10],
        });
        L.marker([t.lat, t.lng], { icon })
          .bindTooltip(`${escapeHtml(formatStopKindLabel(t.stopKind))}: ${escapeHtml(t.label)}`, {
            direction: 'top',
          })
          .addTo(this.stopOverlayLayer);
      }
    }
  }

  private initLeafletMap(): void {
    if (!this.mapContainer?.nativeElement || typeof window === 'undefined') return;
    try {
      this.map = L.map(this.mapContainer.nativeElement, {
        center: [environment.rshs3Center.lat, environment.rshs3Center.lng],
        zoom: 15,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(this.map);

      // RSHS III Landmark badge
      L.circleMarker([environment.rshs3Center.lat, environment.rshs3Center.lng], {
        radius: 6,
        color: '#205873',
        fillColor: '#24a6b4',
        fillOpacity: 0.9,
      })
        .bindTooltip('Regional Science High School III', { direction: 'top' })
        .addTo(this.map);

      this.roadOverlayLayer = L.layerGroup().addTo(this.map);
      this.routeOverlayLayer = L.layerGroup().addTo(this.map);
      this.stopOverlayLayer = L.layerGroup().addTo(this.map);
      this.markerLayer = L.layerGroup().addTo(this.map);
      this.renderLeafletMarkers(this.locationsWithFreshness());
    } catch {
      // Graceful fallback in headless/jsdom unit test environments without canvas
    }
  }

  private renderLeafletMarkers(
    items: Array<LiveLocation & { freshness: { label: string; isStale: boolean } }>,
  ): void {
    if (!this.markerLayer) return;
    this.markerLayer.clearLayers();

    for (const loc of items) {
      const staleClass = loc.freshness.isStale ? 'rs-pin-badge--stale' : '';
      const icon = L.divIcon({
        className: 'rs-pin-wrapper',
        html: `<div class="rs-pin-badge ${staleClass}"><span>${loc.initials}</span></div>`,
        iconSize: [44, 30],
        iconAnchor: [22, 15],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon });
      marker.on('click', () => this.selectedMarker.set(loc));
      marker.addTo(this.markerLayer);
    }
  }
}
