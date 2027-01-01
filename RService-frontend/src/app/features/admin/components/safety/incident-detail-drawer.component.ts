import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  SafetyIncidentEvent,
  SafetyIncidentRecord,
  SafetyIncidentStatus,
} from '../../../../core/safety/safety.model';
import { IncidentEvidenceCardComponent } from './incident-evidence-card.component';
import { IncidentMapPreviewComponent } from './incident-map-preview.component';
import { TelemetrySparklinesComponent } from './telemetry-sparklines.component';

@Component({
  selector: 'app-incident-detail-drawer',
  standalone: true,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    IncidentEvidenceCardComponent,
    IncidentMapPreviewComponent,
    TelemetrySparklinesComponent,
  ],
  template: `
    @if (incident(); as inc) {
      <aside class="rs-inc-detail" data-testid="incident-detail-drawer">
        <div class="rs-inc-head">
          <div>
            <span
              class="rs-sev-badge"
              [class.is-sos]="inc.severity === 'sos'"
              [class.is-warn]="inc.severity === 'warning'"
            >
              {{ inc.severity === 'sos' ? 'SOS' : 'WARNING' }} · {{ inc.status.replace('_', ' ') }}
            </span>
            <h3>{{ inc.driverName }} — {{ inc.incidentType.replace('_', ' ') }}</h3>
            <p>{{ inc.corridorContext.corridorName || 'Active route' }} · {{ inc.detectedAt | date: 'medium' }}</p>
          </div>
          @if (inc.isSimulation) {
            <span class="rs-sim-tag">SIMULATION</span>
          }
        </div>

        <p class="rs-inc-summary">{{ inc.summary }}</p>

        <div class="rs-manifest-strip rs-num-tabular">
          <div><span>Total at Risk</span><strong>{{ inc.occupants.total }}</strong></div>
          <div><span>Students</span><strong>{{ inc.occupants.students }}</strong></div>
          <div><span>Teachers</span><strong>{{ inc.occupants.teachers }}</strong></div>
          <div><span>Driver</span><strong>{{ inc.occupants.driver }}</strong></div>
          <div><span>Coords</span><strong>{{ inc.lat | number: '1.4-4' }}, {{ inc.lng | number: '1.4-4' }}</strong></div>
        </div>

        <div class="rs-action-row">
          <input
            type="text"
            placeholder="Dispatch or resolution note..."
            [ngModel]="noteDraft()"
            (ngModelChange)="noteDraft.set($event)"
            data-testid="incident-note-input"
          />
          @if (inc.status === 'sos_active' || inc.status === 'warning' || inc.status === 'countdown') {
            <button type="button" class="btn-ack" data-testid="action-ack-btn" (click)="emit('acknowledged')">
              Acknowledge
            </button>
          }
          @if (inc.status === 'sos_active' || inc.status === 'acknowledged') {
            <button type="button" class="btn-dispatch" data-testid="action-dispatch-btn" (click)="emit('dispatched')">
              Mark Dispatched
            </button>
          }
          @if (inc.status === 'warning' && inc.severity === 'warning') {
            <button type="button" class="btn-esc" data-testid="action-escalate-btn" (click)="emit('sos_active')">
              Escalate to SOS
            </button>
          }
          @if (inc.status !== 'resolved' && inc.status !== 'false_alarm') {
            <button type="button" class="btn-resolve" data-testid="action-resolve-btn" (click)="emit('resolved')">
              Resolve
            </button>
            <button type="button" class="btn-false" data-testid="action-false-alarm-btn" (click)="emit('false_alarm')">
              False Alarm
            </button>
          }
        </div>

        <div class="rs-detail-section">
          <h4>Incident Map &amp; Anonymized Cohort</h4>
          <app-incident-map-preview [incident]="inc" />
        </div>

        <div class="rs-detail-section">
          <h4>Kinematic Telemetry Curves</h4>
          <app-telemetry-sparklines [snapshot]="inc.telemetrySnapshot" />
        </div>

        <div class="rs-detail-section">
          <h4>Heuristic Evidence &amp; Guardrails</h4>
          <app-incident-evidence-card
            [riskScore]="inc.riskScore"
            [brakingOnlyCapped]="inc.brakingOnlyCapped"
            [evidence]="inc.evidence"
          />
        </div>

        <div class="rs-detail-section">
          <h4>Event Timeline</h4>
          <ol class="rs-timeline">
            @for (ev of events(); track ev.id) {
              <li>
                <span class="rs-tl-time rs-num-tabular">{{ ev.createdAt | date: 'shortTime' }}</span>
                <div>
                  <strong>{{ ev.kind.replaceAll('_', ' ') }}</strong>
                  <span>{{ ev.summary }}</span>
                </div>
              </li>
            } @empty {
              <li class="rs-tl-empty">No timeline entries recorded yet.</li>
            }
          </ol>
        </div>
      </aside>
    } @else {
      <div class="rs-inc-placeholder">
        Select an incident from the queue or run a heuristic replay scenario to inspect telemetry curves,
        occupant manifest, map context, and evidence breakdown.
      </div>
    }
  `,
  styles: `
    .rs-inc-detail {
      border: 1px solid #d9dee2;
      border-radius: 6px;
      background: #ffffff;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .rs-inc-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;

      h3 {
        margin: 6px 0 2px;
        font-size: 16px;
        color: var(--rs-deep-blue);
        text-transform: capitalize;
      }

      p {
        margin: 0;
        font-size: 12px;
        color: #606e7b;
      }
    }

    .rs-sev-badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 3px;
      font-size: 10.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.04em;

      &.is-sos {
        background: #fdecec;
        color: #b71c1c;
        border: 1px solid #f2b4b4;
      }

      &.is-warn {
        background: #fff8e1;
        color: #7a5200;
        border: 1px solid #f2c94c;
      }
    }

    .rs-sim-tag {
      padding: 2px 7px;
      border-radius: 3px;
      background: #eef4fb;
      color: #205873;
      font-size: 10px;
      font-weight: 800;
    }

    .rs-inc-summary {
      margin: 0;
      font-size: 12.5px;
      color: #2b3844;
      line-height: 1.45;
    }

    .rs-manifest-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
      gap: 8px;
      background: #f5f8fa;
      border: 1px solid #e2e6ea;
      border-radius: 6px;
      padding: 10px;

      span {
        display: block;
        font-size: 10.5px;
        color: #637280;
        text-transform: uppercase;
      }

      strong {
        font-size: 14px;
        color: #1a2129;
      }
    }

    .rs-action-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;

      input {
        flex: 1 1 200px;
        height: 34px;
        border: 1px solid #cfd8df;
        border-radius: 4px;
        padding: 0 10px;
        font-size: 12px;
      }

      button {
        border: none;
        border-radius: 4px;
        padding: 0 12px;
        height: 34px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }

      .btn-ack { background: var(--rs-deep-blue); color: #ffffff; }
      .btn-dispatch { background: #18707c; color: #ffffff; }
      .btn-esc { background: #c62828; color: #ffffff; }
      .btn-resolve { background: #2e9b63; color: #ffffff; }
      .btn-false { background: #e8ecef; color: #364552; }
    }

    .rs-detail-section {
      h4 {
        margin: 0 0 8px;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #536270;
      }
    }

    .rs-timeline {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 8px;

      li {
        display: grid;
        grid-template-columns: 64px 1fr;
        gap: 10px;
        font-size: 12px;
        padding-bottom: 8px;
        border-bottom: 1px solid #eef1f4;

        &:last-child { border-bottom: none; padding-bottom: 0; }
      }

      .rs-tl-time {
        color: #6f7c89;
        font-weight: 600;
      }

      strong {
        display: block;
        text-transform: capitalize;
        color: #1a2129;
      }

      span {
        color: #546473;
      }

      .rs-tl-empty {
        display: block;
        color: #6f7c89;
      }
    }

    .rs-inc-placeholder {
      border: 1px dashed #c8d3dc;
      border-radius: 6px;
      background: #fafcfd;
      padding: 28px 20px;
      text-align: center;
      font-size: 13px;
      color: #5c6b78;
    }
  `,
})
export class IncidentDetailDrawerComponent {
  readonly incident = input<SafetyIncidentRecord | null>(null);
  readonly events = input<SafetyIncidentEvent[]>([]);
  readonly transition = output<{ status: SafetyIncidentStatus; note?: string }>();

  readonly noteDraft = signal('');

  emit(status: SafetyIncidentStatus): void {
    this.transition.emit({ status, note: this.noteDraft().trim() || undefined });
    this.noteDraft.set('');
  }
}
