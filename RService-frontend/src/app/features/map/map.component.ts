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

  readonly isFullscreen = signal(false);
  readonly selectedMarker = signal<LiveLocation | null>(null);

  readonly locationsWithFreshness = computed(() => {
    const now = this.locationService.nowTick();
    return this.locationService.visibleLocations().map((loc) => ({
      ...loc,
      freshness: formatFreshness(loc.updatedAt, now),
    }));
  });

  private map: L.Map | null = null;
  private markerLayer: L.LayerGroup | null = null;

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
