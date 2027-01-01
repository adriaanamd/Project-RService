import { Component, input, output } from '@angular/core';
import { LoadedRoadNetwork } from '../../../../core/routing/osm/road-network.service';
import {
  WORLD_REGION_PRESETS,
  WorldRegionPreset,
} from '../../../../core/routing/osm/world-regions';

@Component({
  selector: 'app-route-region-picker',
  standalone: true,
  template: `
    <section class="rl-region-bar" data-testid="route-region-picker">
      <div class="rl-region-chips" role="tablist" aria-label="Bataan, Zambales, and Pampanga service zones">
        @for (region of presets; track region.id) {
          <button
            type="button"
            class="rl-chip"
            [class.is-active]="activeRegionId() === region.id"
            [attr.data-testid]="'region-btn-' + region.id"
            [disabled]="loading()"
            (click)="selectRegion.emit(region)"
          >
            {{ region.label }}
          </button>
        }
      </div>

      <div class="rl-region-actions">
        @if (loading()) {
          <button type="button" class="rl-btn rl-btn--ghost" (click)="cancelLoad.emit()">
            Cancel
          </button>
        } @else {
          <button
            type="button"
            class="rl-btn rl-btn--primary"
            data-testid="load-viewport-roads-btn"
            (click)="loadViewport.emit()"
          >
            Load Roads Here
          </button>
        }
      </div>
    </section>

    @if (network(); as net) {
      <div class="rl-net-meta" data-testid="network-meta-strip">
        <span class="rl-pill">
          {{ net.graph.nodeCount.toLocaleString() }} intersections ·
          {{ net.graph.edgeCount.toLocaleString() }} directed edges
        </span>
        <span class="rl-pill rl-pill--source">
          @switch (net.backendSource) {
            @case ('edge-function') { Edge Function · Live OSM }
            @case ('overpass-direct') { Overpass API · Live OSM }
            @default { Real OSM Snapshot }
          }
        </span>
        @if (net.cacheHit) {
          <span class="rl-pill rl-pill--cache">Cached</span>
        }
        <span class="rl-attr">{{ net.graph.metadata.attribution }}</span>
      </div>
    }
    @if (error(); as err) {
      <div class="rl-error-banner" role="alert">{{ err }}</div>
    }
  `,
  styles: `
    .rl-region-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .rl-region-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .rl-chip {
      padding: 6px 11px;
      border-radius: 999px;
      border: 1px solid #d5dfe5;
      background: #ffffff;
      color: #284250;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 140ms ease;
    }
    .rl-chip:hover:not(:disabled) {
      border-color: #24a6b4;
      color: #0f766e;
    }
    .rl-chip.is-active {
      background: #205873;
      border-color: #205873;
      color: #ffffff;
    }
    .rl-btn {
      padding: 7px 14px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 700;
      border: 1px solid transparent;
      cursor: pointer;
    }
    .rl-btn--primary {
      background: #24a6b4;
      color: #ffffff;
    }
    .rl-btn--ghost {
      background: #f1f5f9;
      color: #334155;
      border-color: #cbd5e1;
    }
    .rl-net-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      margin-top: 8px;
      font-size: 11.5px;
    }
    .rl-pill {
      padding: 3px 9px;
      border-radius: 999px;
      background: #eef4f7;
      color: #204050;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .rl-pill--source {
      background: #e6f7ee;
      color: #166534;
    }
    .rl-pill--cache {
      background: #fef9c3;
      color: #854d0e;
    }
    .rl-attr {
      color: #64748b;
      margin-left: auto;
    }
    .rl-error-banner {
      margin-top: 8px;
      padding: 8px 12px;
      border-radius: 8px;
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
      font-size: 12px;
    }
  `,
})
export class RouteRegionPickerComponent {
  readonly presets = WORLD_REGION_PRESETS;
  readonly activeRegionId = input<string>('rshs3-olongapo');
  readonly network = input<LoadedRoadNetwork | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);

  readonly selectRegion = output<WorldRegionPreset>();
  readonly loadViewport = output<void>();
  readonly cancelLoad = output<void>();
}
