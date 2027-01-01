import { Component, input, output, signal } from '@angular/core';
import { formatDistance, formatDuration } from '../../../../core/routing/bmssp/geo.util';
import { colorForStopKind, formatStopKindLabel } from '../../../../core/routing/routing-stops';
import { RoutingAssignment } from '../../../../core/routing/routing.service';

@Component({
  selector: 'app-routing-assignments',
  standalone: true,
  template: `
    <section class="rl-assign-card" data-testid="routing-assignments">
      <div class="rl-assign-head">
        <h3>Nearest-Source Assignments &amp; Street Directions</h3>
        <span class="rl-count">{{ assignments().length }} targets</span>
      </div>

      @for (item of assignments(); track item.target.id) {
        <div class="rl-assign-row">
          <div class="rl-assign-line">
            <button
              type="button"
              class="rl-assign-summary"
              (click)="toggleExpand(item.target.id)"
            >
              <div>
                <div class="rl-title-row">
                  <strong>{{ item.target.label }}</strong>
                  <span
                    class="rl-kind-badge"
                    [style.background]="colorForKind(item.target.stopKind)"
                  >
                    {{ labelForKind(item.target.stopKind) }}
                  </span>
                </div>
                <span class="rl-sub">
                  @if (item.path.reachable && item.assignedSource) {
                    Assigned to <b>{{ item.assignedSource.label }}</b>
                  } @else {
                    Unreachable within current bound B
                  }
                </span>
              </div>
              <div class="rl-assign-stats">
                @if (item.path.reachable) {
                  <span class="rl-dist">{{ formatDist(item.path.distanceMeters) }}</span>
                  <span class="rl-eta">{{ formatDur(item.path.durationSeconds) }}</span>
                } @else {
                  <span class="rl-unreach">Out of bound</span>
                }
              </div>
            </button>
            <button
              type="button"
              class="rl-remove-btn"
              title="Remove stop"
              aria-label="Remove stop"
              (click)="removeTarget.emit(item.target.id)"
            >
              ✕
            </button>
          </div>

          @if (expandedId() === item.target.id && item.path.steps.length > 0) {
            <ol class="rl-steps">
              @for (step of item.path.steps; track $index) {
                <li>
                  <span>{{ step.roadName }}</span>
                  <span class="rl-step-meta">
                    {{ formatDist(step.distanceMeters) }} · {{ formatDur(step.durationSeconds) }}
                  </span>
                </li>
              }
            </ol>
          }
        </div>
      } @empty {
        <p class="rl-empty">
          Add target pins on the Leaflet map or click "Use Fleet GPS" to assign students to nearest shuttles along real OSM roads.
        </p>
      }
    </section>
  `,
  styles: `
    .rl-assign-card {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      background: #fff;
      padding: 14px;
    }
    .rl-assign-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }
    .rl-assign-head h3 {
      margin: 0;
      font-size: 14px;
      color: #0f172a;
    }
    .rl-count {
      font-size: 11px;
      font-weight: 700;
      color: #64748b;
    }
    .rl-assign-row {
      border-top: 1px solid #f1f5f9;
      padding: 4px 0;
    }
    .rl-assign-line {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .rl-assign-summary {
      flex: 1;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding: 6px 4px;
      border: none;
      background: transparent;
      text-align: left;
      cursor: pointer;
    }
    .rl-title-row {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    .rl-assign-summary strong {
      font-size: 12.5px;
      color: #1e293b;
    }
    .rl-kind-badge {
      padding: 1px 6px;
      border-radius: 999px;
      color: #fff;
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .rl-remove-btn {
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 12px;
      padding: 4px;
      cursor: pointer;
    }
    .rl-remove-btn:hover {
      color: #dc2626;
    }
    .rl-sub {
      display: block;
      font-size: 11.5px;
      color: #64748b;
    }
    .rl-assign-stats {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .rl-dist {
      font-size: 12px;
      font-weight: 700;
      color: #0f766e;
    }
    .rl-eta {
      font-size: 11px;
      color: #64748b;
    }
    .rl-unreach {
      font-size: 11px;
      font-weight: 700;
      color: #b91c1c;
    }
    .rl-steps {
      margin: 4px 0 8px 18px;
      padding: 0;
      font-size: 11.5px;
      color: #334155;
    }
    .rl-steps li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 0;
    }
    .rl-step-meta {
      color: #64748b;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .rl-empty {
      margin: 0;
      font-size: 12px;
      color: #64748b;
    }
  `,
})
export class RoutingAssignmentsComponent {
  readonly assignments = input<readonly RoutingAssignment[]>([]);
  readonly removeTarget = output<string>();
  readonly expandedId = signal<string | null>(null);

  formatDist = formatDistance;
  formatDur = formatDuration;
  labelForKind = formatStopKindLabel;
  colorForKind = colorForStopKind;

  toggleExpand(id: string): void {
    this.expandedId.update((cur) => (cur === id ? null : id));
  }
}
