import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BmsspTraceEvent, CostMetric } from '../../../../core/routing/bmssp/bmssp.types';
import { TripDirection } from '../../../../core/routing/routing-stops';

export type MapPickMode =
  | 'source'
  | 'student_home'
  | 'pickup_zone'
  | 'dropoff_zone'
  | 'campus'
  | 'none';

export interface LayerToggles {
  showRoads: boolean;
  showVoronoi: boolean;
  showPivots: boolean;
  showRoutes: boolean;
}

@Component({
  selector: 'app-routing-controls',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="rl-controls" data-testid="routing-controls">
      <div class="rl-group">
        <span class="rl-label">Trip Mode &amp; Click Pin Type</span>
        <div class="rl-seg" data-testid="trip-direction-selector">
          <button
            type="button"
            [class.is-active]="tripDirection() === 'multi_stop'"
            (click)="tripDirectionChange.emit('multi_stop')"
          >
            All Stops
          </button>
          <button
            type="button"
            [class.is-active]="tripDirection() === 'to_school'"
            data-testid="trip-to-school-btn"
            (click)="tripDirectionChange.emit('to_school')"
          >
            Pickup → School
          </button>
          <button
            type="button"
            [class.is-active]="tripDirection() === 'to_home'"
            data-testid="trip-to-home-btn"
            (click)="tripDirectionChange.emit('to_home')"
          >
            Dismissal → Homes
          </button>
        </div>

        <div class="rl-pick-grid">
          <button
            type="button"
            [class.is-active]="pickMode() === 'source'"
            data-testid="pick-source-btn"
            (click)="pickModeChange.emit('source')"
          >
            + Shuttle (S)
          </button>
          <button
            type="button"
            [class.is-active]="pickMode() === 'student_home'"
            data-testid="pick-home-btn"
            (click)="pickModeChange.emit('student_home')"
          >
            + Home
          </button>
          <button
            type="button"
            [class.is-active]="pickMode() === 'pickup_zone'"
            data-testid="pick-pickup-btn"
            (click)="pickModeChange.emit('pickup_zone')"
          >
            + Pickup Zone
          </button>
          <button
            type="button"
            [class.is-active]="pickMode() === 'dropoff_zone'"
            data-testid="pick-dropoff-btn"
            (click)="pickModeChange.emit('dropoff_zone')"
          >
            + Drop-off Zone
          </button>
          <button
            type="button"
            [class.is-active]="pickMode() === 'campus'"
            data-testid="pick-campus-btn"
            (click)="pickModeChange.emit('campus')"
          >
            + Campus
          </button>
          <button
            type="button"
            [class.is-active]="pickMode() === 'none'"
            (click)="pickModeChange.emit('none')"
          >
            Pan
          </button>
        </div>
        <div class="rl-quick-row">
          <button type="button" class="rl-btn-sm" (click)="loadFleetPins.emit()">
            Fleet + Stops
          </button>
          <button type="button" class="rl-btn-sm" (click)="clearPins.emit()">
            Clear Pins
          </button>
        </div>
      </div>

      <div class="rl-group">
        <span class="rl-label">Cost Metric &amp; Bound B</span>
        <div class="rl-seg">
          <button
            type="button"
            [class.is-active]="metric() === 'duration'"
            (click)="metricChange.emit('duration')"
          >
            Fastest
          </button>
          <button
            type="button"
            [class.is-active]="metric() === 'distance'"
            (click)="metricChange.emit('distance')"
          >
            Shortest
          </button>
          <button
            type="button"
            [class.is-active]="metric() === 'safest'"
            (click)="metricChange.emit('safest')"
          >
            Safest
          </button>
          <button
            type="button"
            [class.is-active]="metric() === 'balanced'"
            (click)="metricChange.emit('balanced')"
          >
            Balanced
          </button>
        </div>

        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="useBound()"
            (change)="useBoundChange.emit($any($event.target).checked)"
          />
          <span>Enforce upper bound B</span>
        </label>

        @if (useBound()) {
          <div class="rl-slider-row">
            <input
              type="range"
              [min]="metric() === 'distance' ? 200 : 30"
              [max]="metric() === 'distance' ? 6000 : 600"
              [step]="metric() === 'distance' ? 100 : 15"
              [ngModel]="boundValue()"
              (ngModelChange)="boundValueChange.emit(+$event)"
            />
            <span class="rl-val">
              {{ boundValue() }} {{ metric() === 'distance' ? 'm' : 's' }}
            </span>
          </div>
        }
      </div>

      <div class="rl-group">
        <span class="rl-label">Algorithm &amp; Layers</span>
        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="useConstantDegree()"
            (change)="constantDegreeChange.emit($any($event.target).checked)"
          />
          <span>Constant-degree transform (deg ≤ 2)</span>
        </label>
        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="layers().showRoads"
            (change)="toggleLayer('showRoads', $any($event.target).checked)"
          />
          <span>Real OSM road graph</span>
        </label>
        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="layers().showVoronoi"
            (change)="toggleLayer('showVoronoi', $any($event.target).checked)"
          />
          <span>Multi-source Voronoi regions</span>
        </label>
        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="layers().showPivots"
            (change)="toggleLayer('showPivots', $any($event.target).checked)"
          />
          <span>Selected pivots (P)</span>
        </label>
        <label class="rl-check">
          <input
            type="checkbox"
            [checked]="layers().showRoutes"
            (change)="toggleLayer('showRoutes', $any($event.target).checked)"
          />
          <span>Shortest path polylines</span>
        </label>
      </div>

      <div class="rl-group">
        <button
          type="button"
          class="rl-run-btn"
          data-testid="run-bmssp-btn"
          [disabled]="computing() || sourceCount() === 0"
          (click)="runBmssp.emit()"
        >
          {{ computing() ? 'Running BMSSP…' : 'Run BMSSP & Compare' }}
        </button>

        @if (totalTraceSteps() > 0) {
          <div class="rl-trace-box" data-testid="trace-controls">
            <div class="rl-trace-head">
              <span>Trace Step {{ traceIndex() + 1 }} / {{ totalTraceSteps() }}</span>
              @if (currentTraceEvent(); as ev) {
                <span class="rl-ev-badge">{{ ev.type }} · L{{ ev.level }}</span>
              }
            </div>
            <input
              type="range"
              [min]="0"
              [max]="totalTraceSteps() - 1"
              [ngModel]="traceIndex()"
              (ngModelChange)="traceSeek.emit(+$event)"
            />
            <div class="rl-trace-btns">
              <button type="button" (click)="traceBack.emit()">◀</button>
              <button type="button" (click)="traceTogglePlay.emit()">
                {{ tracePlaying() ? 'Pause' : 'Play' }}
              </button>
              <button type="button" (click)="traceForward.emit()">▶</button>
              <button type="button" (click)="traceReset.emit()">Reset</button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    .rl-controls {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
      padding: 12px;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #f8fafc;
    }
    .rl-group {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .rl-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      font-weight: 700;
      color: #475569;
    }
    .rl-seg {
      display: flex;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
    }
    .rl-seg button {
      flex: 1;
      border: none;
      background: transparent;
      padding: 6px 8px;
      font-size: 11.5px;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
    }
    .rl-seg button.is-active {
      background: #205873;
      color: #fff;
    }
    .rl-pick-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 4px;
    }
    .rl-pick-grid button {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #fff;
      padding: 5px 4px;
      font-size: 10.5px;
      font-weight: 600;
      color: #334155;
      cursor: pointer;
    }
    .rl-pick-grid button.is-active {
      background: #205873;
      border-color: #205873;
      color: #fff;
    }
    .rl-quick-row {
      display: flex;
      gap: 6px;
    }
    .rl-btn-sm {
      flex: 1;
      padding: 5px 8px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #fff;
      font-size: 11.5px;
      font-weight: 600;
      color: #1e293b;
      cursor: pointer;
    }
    .rl-check {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: #334155;
      cursor: pointer;
    }
    .rl-slider-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .rl-slider-row input {
      flex: 1;
    }
    .rl-val {
      font-size: 11.5px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #0f766e;
      min-width: 58px;
      text-align: right;
    }
    .rl-run-btn {
      padding: 9px 12px;
      border: none;
      border-radius: 8px;
      background: linear-gradient(90deg, #205873, #24a6b4);
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .rl-run-btn:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .rl-trace-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid #e2e8f0;
    }
    .rl-trace-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 11px;
      font-weight: 600;
      color: #334155;
    }
    .rl-ev-badge {
      padding: 2px 6px;
      border-radius: 999px;
      background: #e0f2fe;
      color: #0369a1;
      font-family: ui-monospace, monospace;
      font-size: 10.5px;
    }
    .rl-trace-btns {
      display: flex;
      gap: 4px;
    }
    .rl-trace-btns button {
      flex: 1;
      padding: 4px 6px;
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }
  `,
})
export class RoutingControlsComponent {
  readonly pickMode = input<MapPickMode>('source');
  readonly tripDirection = input<TripDirection>('multi_stop');
  readonly metric = input<CostMetric>('distance');
  readonly useBound = input(false);
  readonly boundValue = input(2500);
  readonly useConstantDegree = input(false);
  readonly layers = input<LayerToggles>({
    showRoads: true,
    showVoronoi: true,
    showPivots: true,
    showRoutes: true,
  });
  readonly computing = input(false);
  readonly sourceCount = input(0);
  readonly totalTraceSteps = input(0);
  readonly traceIndex = input(-1);
  readonly tracePlaying = input(false);
  readonly currentTraceEvent = input<BmsspTraceEvent | null>(null);

  readonly pickModeChange = output<MapPickMode>();
  readonly tripDirectionChange = output<TripDirection>();
  readonly metricChange = output<CostMetric>();
  readonly useBoundChange = output<boolean>();
  readonly boundValueChange = output<number>();
  readonly constantDegreeChange = output<boolean>();
  readonly layersChange = output<LayerToggles>();
  readonly loadFleetPins = output<void>();
  readonly clearPins = output<void>();
  readonly runBmssp = output<void>();
  readonly traceBack = output<void>();
  readonly traceForward = output<void>();
  readonly traceTogglePlay = output<void>();
  readonly traceReset = output<void>();
  readonly traceSeek = output<number>();

  toggleLayer(key: keyof LayerToggles, value: boolean): void {
    this.layersChange.emit({ ...this.layers(), [key]: value });
  }
}
