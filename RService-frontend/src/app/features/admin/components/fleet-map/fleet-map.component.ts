import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  input,
  output,
} from '@angular/core';
import * as L from 'leaflet';
import { environment } from '../../../../../environments/environment';
import { LiveLocation } from '../../../../core/models/location.model';
import { LocationService } from '../../../../core/services/location.service';
import { formatFreshness } from '../../../../core/utils/initials.util';
import { renderServiceAreaBorders } from '../../../../core/routing/leaflet-overlay.util';
import { SERVICE_AREA_MAP_BOUNDS } from '../../../../core/routing/service-area';

@Component({
  selector: 'app-admin-fleet-map',
  standalone: true,
  templateUrl: './fleet-map.component.html',
  styleUrl: './fleet-map.component.scss',
})
export class AdminFleetMapComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  private readonly locationService = inject(LocationService);

  readonly locations = input<LiveLocation[]>([]);
  readonly focusedDriverId = input<string | null>(null);
  readonly heightPx = input<number>(300);
  readonly driverSelected = output<string>();

  private map: L.Map | null = null;
  private markerLayer: L.LayerGroup | null = null;

  constructor() {
    effect(() => {
      const locs = this.locations();
      const focused = this.focusedDriverId();
      const now = this.locationService.nowTick();
      if (this.map && this.markerLayer) {
        this.renderMarkers(locs, focused, now);
      }
    });

    effect(() => {
      const focused = this.focusedDriverId();
      const locs = this.locations();
      if (!focused || !this.map) return;
      const target = locs.find((l) => l.userId === focused);
      if (target) {
        this.map.setView([target.lat, target.lng], 16, { animate: true });
      }
    });
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
    this.markerLayer = null;
  }

  centerOnCampus(): void {
    this.map?.setView([environment.rshs3Center.lat, environment.rshs3Center.lng], 14, {
      animate: true,
    });
  }

  zoomIn(): void {
    this.map?.zoomIn();
  }

  zoomOut(): void {
    this.map?.zoomOut();
  }

  private initMap(): void {
    if (!this.mapEl?.nativeElement || typeof window === 'undefined') return;
    try {
      this.map = L.map(this.mapEl.nativeElement, {
        center: [environment.rshs3Center.lat, environment.rshs3Center.lng],
        zoom: 14,
        minZoom: 9,
        maxBounds: SERVICE_AREA_MAP_BOUNDS,
        maxBoundsViscosity: 0.9,
        zoomControl: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 19,
      }).addTo(this.map);

      const borderLayer = L.layerGroup().addTo(this.map);
      renderServiceAreaBorders(borderLayer);

      L.circleMarker([environment.rshs3Center.lat, environment.rshs3Center.lng], {
        radius: 7,
        color: '#205873',
        weight: 2,
        fillColor: '#24a6b4',
        fillOpacity: 0.9,
      })
        .bindTooltip('RSHS III Campus', { direction: 'top' })
        .addTo(this.map);

      this.markerLayer = L.layerGroup().addTo(this.map);
      this.renderMarkers(this.locations(), this.focusedDriverId(), this.locationService.nowTick());
    } catch {
      // Fallback for jsdom or headless test environments without canvas
    }
  }

  private renderMarkers(locs: LiveLocation[], focusedId: string | null, nowMs: number): void {
    if (!this.markerLayer) return;
    this.markerLayer.clearLayers();

    for (const loc of locs) {
      const freshness = formatFreshness(loc.updatedAt, nowMs);
      const isFocused = focusedId === loc.userId;
      const classes = [
        'rs-fleet-pin',
        freshness.isStale ? 'is-stale' : '',
        isFocused ? 'is-focused' : '',
      ]
        .filter(Boolean)
        .join(' ');

      const icon = L.divIcon({
        className: 'rs-fleet-pin-host',
        html: `<div class="${classes}"><span>${loc.initials}</span></div>`,
        iconSize: [44, 30],
        iconAnchor: [22, 15],
      });

      const marker = L.marker([loc.lat, loc.lng], { icon });
      marker.bindTooltip(`${loc.fullName} · ${freshness.label}`, { direction: 'top' });
      marker.on('click', () => {
        this.driverSelected.emit(loc.userId);
      });
      marker.addTo(this.markerLayer);
    }
  }
}
