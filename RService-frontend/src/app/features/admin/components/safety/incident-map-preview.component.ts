import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, effect, input } from '@angular/core';
import * as L from 'leaflet';
import { BZP_EXPRESSWAY_CORRIDORS } from '../../../../core/safety/safety-config';
import { SafetyIncidentRecord } from '../../../../core/safety/safety.model';

@Component({
  selector: 'app-incident-map-preview',
  standalone: true,
  template: `
    <div class="rs-inc-map-wrap">
      <div #mapEl class="rs-inc-map" data-testid="incident-map-preview"></div>
      <div class="rs-inc-map-legend">
        <span><i class="dot-trail"></i>Shuttle path</span>
        <span><i class="dot-impact"></i>Incident point</span>
        <span><i class="dot-cohort"></i>Anonymized cohort</span>
      </div>
    </div>
  `,
  styles: `
    .rs-inc-map-wrap {
      border: 1px solid #d9dee2;
      border-radius: 6px;
      overflow: hidden;
      background: #eaf1f4;
      isolation: isolate;
    }

    .rs-inc-map {
      height: 220px;
      width: 100%;
    }

    .rs-inc-map-legend {
      display: flex;
      gap: 14px;
      flex-wrap: wrap;
      padding: 6px 10px;
      background: #ffffff;
      border-top: 1px solid #e2e6ea;
      font-size: 11px;
      color: #51606e;

      span {
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }

      i {
        display: inline-block;
        width: 9px;
        height: 9px;
        border-radius: 50%;
      }

      .dot-trail { background: #18707c; }
      .dot-impact { background: #c62828; }
      .dot-cohort { background: #d98200; }
    }
  `,
})
export class IncidentMapPreviewComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;
  readonly incident = input<SafetyIncidentRecord | null>(null);

  private map: L.Map | null = null;
  private layer: L.LayerGroup | null = null;

  constructor() {
    effect(() => {
      const inc = this.incident();
      if (this.map && this.layer && inc) {
        this.renderIncident(inc);
      }
    });
  }

  ngAfterViewInit(): void {
    const el = this.mapEl?.nativeElement;
    if (!el || typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) {
      return;
    }
    try {
      this.map = L.map(el, { zoomControl: true, attributionControl: false }).setView([14.901, 120.456], 15);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(this.map);
      this.layer = L.layerGroup().addTo(this.map);
      const inc = this.incident();
      if (inc) this.renderIncident(inc);
    } catch {
      // Headless fallback safely skips tile map init
    }
  }

  ngOnDestroy(): void {
    this.map?.remove();
    this.map = null;
  }

  private renderIncident(inc: SafetyIncidentRecord): void {
    if (!this.map || !this.layer) return;
    this.layer.clearLayers();

    const corridor = BZP_EXPRESSWAY_CORRIDORS.find((c) => c.id === inc.corridorContext.corridorId);
    if (corridor) {
      L.polyline(
        corridor.polyline.map((p) => [p.lat, p.lng] as [number, number]),
        { color: '#205873', weight: 3, dashArray: '6 5', opacity: 0.6 },
      ).addTo(this.layer);
    }

    const trail = inc.telemetrySnapshot.map((p) => [p.lat, p.lng] as [number, number]);
    if (trail.length >= 2) {
      L.polyline(trail, {
        color: inc.severity === 'sos' ? '#c62828' : '#18707c',
        weight: 4,
      }).addTo(this.layer);
    }

    for (const pt of inc.cohortSummary.latestPoints ?? []) {
      const color =
        pt.status === 'blackout'
          ? '#424242'
          : pt.status === 'anomaly'
            ? '#d98200'
            : pt.status === 'braking'
              ? '#f2b705'
              : '#2e9b63';
      L.circleMarker([pt.lat, pt.lng], {
        radius: 5,
        color: '#ffffff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.92,
      })
        .bindTooltip(`${pt.initials} (${pt.role}, ${pt.status})`)
        .addTo(this.layer);
    }

    L.circleMarker([inc.lat, inc.lng], {
      radius: 9,
      color: '#ffffff',
      weight: 2.5,
      fillColor: inc.severity === 'sos' ? '#c62828' : '#d98200',
      fillOpacity: 1,
    })
      .bindTooltip(`${inc.driverName} · ${inc.occupants.total} occupants`)
      .addTo(this.layer);

    this.map.setView([inc.lat, inc.lng], 15);
  }
}
