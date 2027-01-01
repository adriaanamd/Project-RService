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
import { RideEventType } from '../../core/models/ride.model';
import { AuthService } from '../../core/services/auth.service';
import { LocationService } from '../../core/services/location.service';
import { RideService } from '../../core/services/ride.service';
import { SafetyService } from '../../core/services/safety.service';
import { formatFreshness } from '../../core/utils/initials.util';
import { BoundingBox } from '../../core/routing/bmssp/graph.types';
import {
  colorForSourceIndex,
  escapeHtml,
  renderRoadNetworkLayer,
  renderRouteAssignmentsLayer,
  renderSelectableRouteAlternatives,
  renderServiceAreaBorders,
} from '../../core/routing/leaflet-overlay.util';
import { RouteOption } from '../../core/routing/bmssp/bmssp.types';
import { SERVICE_AREA_MAP_BOUNDS } from '../../core/routing/service-area';
import {
  colorForStopKind,
  formatStopKindLabel,
  TripDirection,
} from '../../core/routing/routing-stops';
import {
  RoutingAssignment,
  RoutingComputation,
  RoutingPin,
  RoutingService,
} from '../../core/routing/routing.service';
import { DriverRouteSheetComponent } from './driver-route-sheet/driver-route-sheet.component';
import { ParentSafetyBannerComponent } from './parent-safety-banner/parent-safety-banner.component';
import { QuickManifestSheetComponent } from './quick-manifest-sheet/quick-manifest-sheet.component';
import { SafetyCheckinModalComponent } from './safety-checkin-modal/safety-checkin-modal.component';
import { SafetySosHudComponent } from './safety-sos-hud/safety-sos-hud.component';

@Component({
  selector: 'app-map',
  standalone: true,
  imports: [
    RouterLink,
    DriverRouteSheetComponent,
    SafetySosHudComponent,
    SafetyCheckinModalComponent,
    QuickManifestSheetComponent,
    ParentSafetyBannerComponent,
  ],
  templateUrl: './map.component.html',
  styleUrl: './map.component.scss',
})
export class MapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLDivElement>;

  readonly auth = inject(AuthService);
  readonly locationService = inject(LocationService);
  readonly rideService = inject(RideService);
  readonly safetyService = inject(SafetyService);
  readonly routing = inject(RoutingService);

  readonly isDriver = computed(() => this.auth.currentUser()?.role === 'driver');
  readonly isParent = computed(() => this.auth.currentUser()?.role === 'parent');
  readonly showSafetyHud = computed(() => {
    const role = this.auth.currentUser()?.role;
    return role === 'driver' || role === 'student';
  });
  readonly manifestSheetOpen = signal(false);
  readonly parentActiveIncident = computed(() => {
    if (!this.isParent()) return null;
    return (
      this.safetyService
        .incidents()
        .find((i) => ['sos_active', 'acknowledged', 'dispatched'].includes(i.status)) ?? null
    );
  });
  readonly isFullscreen = signal(false);
  readonly selectedMarker = signal<LiveLocation | null>(null);
  readonly routingDrawerOpen = signal(false);
  readonly tripDirection = signal<TripDirection>('to_school');
  readonly activeComputation = signal<RoutingComputation | null>(null);
  readonly routeOptions = signal<readonly RouteOption[]>([]);
  readonly selectedRouteOptionId = signal<string | null>(null);
  readonly completedStudentIds = signal<Set<string>>(new Set<string>());
  readonly absentStudentNames = computed<string[]>(() =>
    this.auth
      .assignedStudents()
      .filter((s) => s.isAbsentToday)
      .map((s) => s.fullName),
  );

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
    // Drivers get active road-network pickup/drop-off routing automatically on open.
    if (this.isDriver()) {
      this.routingDrawerOpen.set(true);
      void this.runBmsspOverlay();
    }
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

  async onManualSosTriggered(): Promise<void> {
    await this.safetyService.triggerManualSos('Manual SOS activated from shuttle map');
  }

  async onCheckinSafe(): Promise<void> {
    const id = this.safetyService.activeCheckinIncidentId();
    if (id) await this.safetyService.respondToCheckin(id, 'safe');
  }

  async onCheckinSosNow(): Promise<void> {
    const id = this.safetyService.activeCheckinIncidentId();
    if (id) await this.safetyService.respondToCheckin(id, 'need_help');
  }

  async onSaveManifest(payload: { teachers: number; students: number }): Promise<void> {
    await this.safetyService.updateManifest(payload.teachers, payload.students);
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

  async markBoarding(event: {
    studentId: string;
    label: string;
    type: RideEventType;
  }): Promise<void> {
    await this.rideService.markEvent(
      event.studentId,
      event.type,
      `Route stop: ${event.label}`,
    );
    this.completedStudentIds.update((prev) => {
      const next = new Set(prev);
      next.add(event.studentId);
      return next;
    });
    if (event.type === 'absent') {
      void this.runBmsspOverlay();
    }
  }

  focusAssignment(item: RoutingAssignment): void {
    if (this.map && item.path.reachable) {
      this.map.setView([item.target.lat, item.target.lng], 16, { animate: true });
    }
    const comp = this.activeComputation();
    const net = this.routing.activeNetwork();
    if (comp && net && item.path.reachable) {
      void this.loadOptionsForTarget(net, comp.snappedSources, item.target);
    }
  }

  selectRouteOption(optionId: string): void {
    this.selectedRouteOptionId.set(optionId);
    if (this.routeOverlayLayer && this.routeOptions().length > 0) {
      renderSelectableRouteAlternatives(
        this.routeOverlayLayer,
        this.routeOptions(),
        optionId,
        (id) => this.selectRouteOption(id),
      );
    }
  }

  private async loadOptionsForTarget(
    network: NonNullable<ReturnType<RoutingService['activeNetwork']>>,
    sources: readonly RoutingPin[],
    target: RoutingPin,
  ): Promise<void> {
    const res = await this.routing.computeRouteOptions(network, sources, target);
    this.routeOptions.set(res.options);
    const chosenId = res.recommendedOptionId ?? res.options[0]?.id ?? null;
    this.selectedRouteOptionId.set(chosenId);
    if (this.routeOverlayLayer && res.options.length > 0) {
      renderSelectableRouteAlternatives(
        this.routeOverlayLayer,
        res.options,
        chosenId,
        (id) => this.selectRouteOption(id),
      );
    }
  }

  async runBmsspOverlay(useViewport = false): Promise<void> {
    try {
      const network =
        useViewport && this.map
          ? await this.routing.loadViewport(this.currentMapBbox(), 'Live Map Viewport')
          : await this.routing.ensureDefaultNetwork();

      const visible = this.locationService.visibleLocations();
      const currentUser = this.auth.currentUser();
      const absentIds = new Set(
        this.auth
          .assignedStudents()
          .filter((s) => s.isAbsentToday)
          .map((s) => s.userId),
      );
      const studentNameById = new Map(
        this.auth.assignedStudents().map((s) => [s.userId, s.fullName]),
      );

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

      // Include driver self location if not yet present in visibleLocations.
      if (this.isDriver() && currentUser && shuttles.length === 0) {
        shuttles.push({
          id: `drv-${currentUser.id}`,
          label: currentUser.fullName,
          initials: currentUser.fullName.slice(0, 2).toUpperCase(),
          lat: environment.rshs3Center.lat,
          lng: environment.rshs3Center.lng,
          kind: 'source',
          stopKind: 'shuttle',
        });
      }

      // Skip absent students on driver routes so the queue only visits active stops.
      const savedStops = this.routing.getStopsForRegion('rshs3-olongapo').filter((stop) => {
        if (!this.isDriver() || stop.kind !== 'student_home') return true;
        return !this.auth
          .assignedStudents()
          .some((s) => s.isAbsentToday && stop.label.includes(s.fullName.split(' ')[0]));
      });

      const liveStudentHomes = visible
        .filter((l) => l.role !== 'driver' && !absentIds.has(l.userId))
        .map((l) => ({
          id: `stop-live-home-${l.userId}`,
          regionId: 'rshs3-olongapo',
          label: studentNameById.get(l.userId) ?? l.fullName,
          initials: l.initials,
          kind: 'student_home' as const,
          lat: l.lat,
          lng: l.lng,
          studentId: l.userId,
        }));

      const nonDuplicateSaved = savedStops.filter(
        (s) =>
          !liveStudentHomes.some(
            (h) => Math.abs(h.lat - s.lat) < 0.00025 && Math.abs(h.lng - s.lng) < 0.00025,
          ),
      );
      const allStops = [...nonDuplicateSaved, ...liveStudentHomes];
      const { sources, targets } = this.routing.buildTripPins(
        this.tripDirection(),
        shuttles,
        allStops,
      );

      // Preserve studentId linkage for one-tap Pick Up / Drop / Absent buttons.
      const studentIdByStopId = new Map<string, string>();
      for (const h of liveStudentHomes) {
        if (h.studentId) studentIdByStopId.set(h.id, h.studentId);
      }
      const enrichedTargets: RoutingPin[] = targets.map((t) => ({
        ...t,
        studentId: studentIdByStopId.get(t.id),
      }));

      const comp = await this.routing.computeMultiSourceRoutes(network, sources, enrichedTargets, {
        metric: 'duration',
        bound: null,
        useConstantDegree: false,
        tripDirection: this.tripDirection(),
        recordTrace: false,
        compareWithDijkstra: false,
      });

      this.activeComputation.set(comp);
      this.renderBmsspOverlays(comp);

      // Compute Waze / Google Maps-style selectable multi-weight routes for the active next stop.
      const primaryStop = comp.orderedAssignments.find((a) => a.path.distanceMeters > 0) ?? comp.orderedAssignments[0];
      if (primaryStop) {
        await this.loadOptionsForTarget(network, comp.snappedSources, primaryStop.target);
      } else {
        this.routeOptions.set([]);
        this.selectedRouteOptionId.set(null);
      }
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
        minZoom: 9,
        maxBounds: SERVICE_AREA_MAP_BOUNDS,
        maxBoundsViscosity: 0.9,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(this.map);

      const borderLayer = L.layerGroup().addTo(this.map);
      renderServiceAreaBorders(borderLayer);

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
