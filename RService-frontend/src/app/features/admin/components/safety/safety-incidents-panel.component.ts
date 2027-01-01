import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  SafetyIncidentRecord,
  SafetyIncidentStatus,
} from '../../../../core/safety/safety.model';
import { SafetyService } from '../../../../core/services/safety.service';
import { IncidentDetailDrawerComponent } from './incident-detail-drawer.component';
import { ScenarioSimulatorPanelComponent } from './scenario-simulator-panel.component';

type IncidentFilter = 'all' | 'sos' | 'warning' | 'resolved';

@Component({
  selector: 'app-admin-safety-panel',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    IncidentDetailDrawerComponent,
    ScenarioSimulatorPanelComponent,
  ],
  template: `
    <div class="rs-safety-admin" data-testid="admin-safety-panel">
      <section class="rs-safety-kpis" data-testid="safety-kpi-strip">
        <article class="rs-sf-kpi" [class.is-alert]="safety.stats().activeSos > 0">
          <span>Active SOS</span>
          <strong class="rs-num-tabular">{{ safety.stats().activeSos }}</strong>
          <small>{{ safety.stats().unacknowledgedSos }} unacknowledged</small>
        </article>
        <article class="rs-sf-kpi is-warn">
          <span>Active Warnings</span>
          <strong class="rs-num-tabular">{{ safety.stats().activeWarnings }}</strong>
          <small>Braking &amp; advisory alerts</small>
        </article>
        <article class="rs-sf-kpi">
          <span>Pending Check-Ins</span>
          <strong class="rs-num-tabular">{{ safety.stats().pendingCheckins }}</strong>
          <small>Awaiting driver response</small>
        </article>
        <article class="rs-sf-kpi">
          <span>Occupants at Risk</span>
          <strong class="rs-num-tabular">{{ safety.stats().occupantsAtRisk }}</strong>
          <small>Students + teachers + drivers</small>
        </article>
        <article class="rs-sf-kpi">
          <span>Resolved Today</span>
          <strong class="rs-num-tabular">{{ safety.stats().resolvedToday }}</strong>
          <small>Closed or false alarm</small>
        </article>
      </section>

      <app-scenario-simulator-panel
        [scenarios]="safety.simulatedScenarios()"
        (runScenario)="onRunScenario($event)"
        (clearAll)="onClearSimulations()"
      />

      <section class="rs-safety-grid">
        <div class="rs-queue-card">
          <div class="rs-queue-head">
            <h3>Safety Incident Queue</h3>
            <div class="rs-filter-row">
              <button
                type="button"
                [class.is-active]="filter() === 'all'"
                data-testid="safety-filter-all"
                (click)="filter.set('all')"
              >
                All
              </button>
              <button
                type="button"
                [class.is-active]="filter() === 'sos'"
                data-testid="safety-filter-sos"
                (click)="filter.set('sos')"
              >
                SOS
              </button>
              <button
                type="button"
                [class.is-active]="filter() === 'warning'"
                data-testid="safety-filter-warning"
                (click)="filter.set('warning')"
              >
                Warnings
              </button>
              <button
                type="button"
                [class.is-active]="filter() === 'resolved'"
                data-testid="safety-filter-resolved"
                (click)="filter.set('resolved')"
              >
                Resolved
              </button>
            </div>
          </div>

          <input
            type="search"
            class="rs-queue-search"
            placeholder="Filter by driver, corridor, or type..."
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />

          <div class="rs-queue-list" data-testid="safety-incident-list">
            @for (inc of filteredIncidents(); track inc.id) {
              <button
                type="button"
                class="rs-queue-item"
                [class.is-selected]="selectedId() === inc.id"
                [class.is-sos]="inc.severity === 'sos'"
                [attr.data-testid]="'incident-row-' + inc.id"
                (click)="selectIncident(inc.id)"
              >
                <div class="rs-qi-top">
                  <span class="rs-qi-sev" [class.is-sos]="inc.severity === 'sos'">
                    {{ inc.severity === 'sos' ? 'SOS' : 'WARN' }}
                  </span>
                  <strong class="rs-qi-score rs-num-tabular">{{ inc.riskScore }}</strong>
                </div>
                <div class="rs-qi-title">{{ inc.driverName }} · {{ inc.incidentType.replaceAll('_', ' ') }}</div>
                <div class="rs-qi-sub">
                  {{ inc.corridorContext.corridorName || 'Active route' }} ·
                  {{ inc.occupants.total }} occupants ·
                  {{ inc.detectedAt | date: 'shortTime' }}
                </div>
                <div class="rs-qi-tags">
                  <span class="rs-tag-status">{{ inc.status.replace('_', ' ') }}</span>
                  @if (inc.brakingOnlyCapped) {
                    <span class="rs-tag-cap">Braking-only cap</span>
                  }
                  @if (inc.isSimulation) {
                    <span class="rs-tag-sim">Replay</span>
                  }
                </div>
              </button>
            } @empty {
              <div class="rs-queue-empty">
                No matching safety incidents. Run a replay scenario above to test sudden braking vs.
                rear-end collision SOS escalation.
              </div>
            }
          </div>
        </div>

        <app-incident-detail-drawer
          [incident]="selectedIncident()"
          [events]="selectedEvents()"
          (transition)="onTransition($event)"
        />
      </section>
    </div>
  `,
  styles: `
    .rs-safety-kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }

    .rs-sf-kpi {
      background: #ffffff;
      border: 1px solid #e2e6ea;
      border-radius: 6px;
      padding: 14px;

      span {
        display: block;
        font-size: 11px;
        font-weight: 700;
        color: #5a6977;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      strong {
        display: block;
        margin: 4px 0 2px;
        font-size: 24px;
        color: var(--rs-deep-blue);
      }

      small {
        font-size: 11.5px;
        color: #6d7b88;
      }

      &.is-alert {
        background: #fff5f5;
        border-color: #e05252;

        strong { color: #b71c1c; }
      }

      &.is-warn strong {
        color: #b56c00;
      }
    }

    .rs-safety-grid {
      display: grid;
      grid-template-columns: minmax(280px, 360px) minmax(0, 1fr);
      gap: 16px;
      align-items: start;
    }

    @media (max-width: 960px) {
      .rs-safety-grid {
        grid-template-columns: 1fr;
      }
    }

    .rs-queue-card {
      background: #ffffff;
      border: 1px solid #d9dee2;
      border-radius: 6px;
      padding: 14px;
    }

    .rs-queue-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 10px;

      h3 {
        margin: 0;
        font-size: 14px;
        color: var(--rs-deep-blue);
      }
    }

    .rs-filter-row {
      display: inline-flex;
      border: 1px solid #d5dde3;
      border-radius: 4px;
      overflow: hidden;

      button {
        border: none;
        border-right: 1px solid #d5dde3;
        background: #f7f7f8;
        color: #425260;
        padding: 4px 8px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;

        &:last-child { border-right: none; }
        &.is-active { background: var(--rs-deep-blue); color: #ffffff; }
      }
    }

    .rs-queue-search {
      width: 100%;
      height: 34px;
      border: 1px solid #d5dde3;
      border-radius: 4px;
      padding: 0 10px;
      font-size: 12px;
      margin-bottom: 10px;
      box-sizing: border-box;
    }

    .rs-queue-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      max-height: 620px;
      overflow-y: auto;
    }

    .rs-queue-item {
      width: 100%;
      text-align: left;
      border: 1px solid #e2e6ea;
      border-left: 3px solid #d98200;
      border-radius: 5px;
      padding: 10px;
      background: #fafcfd;
      cursor: pointer;

      &.is-sos { border-left-color: #c62828; }
      &.is-selected { background: #edf5f8; border-color: var(--rs-deep-blue); }
    }

    .rs-qi-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 4px;
    }

    .rs-qi-sev {
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 10px;
      font-weight: 800;
      background: #fff3cd;
      color: #7a5200;

      &.is-sos {
        background: #fdecec;
        color: #b71c1c;
      }
    }

    .rs-qi-score {
      font-size: 12px;
      color: #205873;
    }

    .rs-qi-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #1a2129;
      text-transform: capitalize;
    }

    .rs-qi-sub {
      font-size: 11px;
      color: #606f7d;
      margin-top: 2px;
    }

    .rs-qi-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 6px;

      span {
        padding: 1px 6px;
        border-radius: 3px;
        font-size: 10px;
        font-weight: 700;
        text-transform: capitalize;
      }

      .rs-tag-status { background: #e8ecef; color: #364552; }
      .rs-tag-cap { background: #fff8e1; color: #7a5200; }
      .rs-tag-sim { background: #eef4fb; color: #205873; }
    }

    .rs-queue-empty {
      font-size: 12px;
      color: #687684;
      padding: 16px 8px;
      text-align: center;
    }
  `,
})
export class AdminSafetyIncidentsPanelComponent {
  readonly safety = inject(SafetyService);

  readonly filter = signal<IncidentFilter>('all');
  readonly search = signal('');
  readonly selectedId = signal<string | null>(null);

  readonly filteredIncidents = computed<SafetyIncidentRecord[]>(() => {
    const mode = this.filter();
    const q = this.search().trim().toLowerCase();
    return this.safety.incidents().filter((inc) => {
      if (mode === 'sos' && inc.severity !== 'sos') return false;
      if (mode === 'warning' && inc.severity !== 'warning') return false;
      if (mode === 'resolved' && !['resolved', 'false_alarm'].includes(inc.status)) return false;
      if (q) {
        const hay = `${inc.driverName} ${inc.incidentType} ${inc.corridorContext.corridorName ?? ''} ${inc.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  readonly selectedIncident = computed<SafetyIncidentRecord | null>(() => {
    const id = this.selectedId();
    const list = this.filteredIncidents();
    if (id) {
      return this.safety.incidents().find((i) => i.id === id) ?? list[0] ?? null;
    }
    return list[0] ?? null;
  });

  readonly selectedEvents = computed(() => {
    const inc = this.selectedIncident();
    return inc ? this.safety.getEventsForIncident(inc.id) : [];
  });

  selectIncident(id: string): void {
    this.selectedId.set(id);
    void this.safety.loadIncidentDetail(id);
  }

  onRunScenario(scenarioId: string): void {
    const { incident } = this.safety.runScenarioSimulation(scenarioId);
    if (incident) {
      this.selectedId.set(incident.id);
    }
  }

  onClearSimulations(): void {
    this.safety.clearSimulatedIncidents();
    this.selectedId.set(null);
  }

  async onTransition(payload: { status: SafetyIncidentStatus; note?: string }): Promise<void> {
    const inc = this.selectedIncident();
    if (!inc) return;
    await this.safety.transitionIncident(inc.id, payload.status, payload.note);
  }
}
