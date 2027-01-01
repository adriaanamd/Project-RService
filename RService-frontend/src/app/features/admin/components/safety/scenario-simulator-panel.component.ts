import { Component, input, output } from '@angular/core';
import { SafetyScenarioDefinition } from '../../../../core/safety/safety.model';

@Component({
  selector: 'app-scenario-simulator-panel',
  standalone: true,
  template: `
    <section class="rs-sim-card" data-testid="scenario-simulator-panel">
      <div class="rs-sim-head">
        <div>
          <h3>Heuristic Scenario Replay Lab (Platform-Agnostic · 0 Apple APIs)</h3>
          <p>
            Works on any road — expressway, national highway, tertiary, or unmapped local street.
            Verify sudden braking stays warning-only while collisions/spinouts trigger SOS with 17 occupants.
          </p>
        </div>
        <button type="button" class="rs-sim-clear" (click)="clearAll.emit()" data-testid="sim-clear-btn">
          Clear Replays
        </button>
      </div>

      <div class="rs-sim-grid">
        @for (s of scenarios(); track s.id) {
          <article class="rs-sim-item" [class.is-sos]="s.expectedOutcome === 'sos'" [class.is-warn]="s.expectedOutcome === 'warning'">
            <div class="rs-sim-top">
              <strong>{{ s.title }}</strong>
              <span class="rs-sim-badge">{{ s.badgeText }}</span>
            </div>
            <p>{{ s.subtitle }}</p>
            <button
              type="button"
              [attr.data-testid]="'sim-run-' + s.id"
              (click)="runScenario.emit(s.id)"
            >
              Run Replay
            </button>
          </article>
        }
      </div>
    </section>
  `,
  styles: `
    .rs-sim-card {
      background: #ffffff;
      border: 1px solid #d9dee2;
      border-radius: 6px;
      padding: 16px;
      margin-bottom: 16px;
    }

    .rs-sim-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      flex-wrap: wrap;
      margin-bottom: 12px;

      h3 {
        margin: 0;
        font-size: 14.5px;
        color: var(--rs-deep-blue);
      }

      p {
        margin: 3px 0 0;
        font-size: 12px;
        color: #5b6977;
      }
    }

    .rs-sim-clear {
      border: 1px solid #d5dde3;
      background: #f7f7f8;
      color: #425260;
      border-radius: 4px;
      padding: 6px 10px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }

    .rs-sim-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
      gap: 10px;
    }

    .rs-sim-item {
      border: 1px solid #e2e6ea;
      border-top: 3px solid #2e9b63;
      border-radius: 5px;
      padding: 11px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      background: #fafcfd;

      &.is-warn { border-top-color: #d98200; }
      &.is-sos { border-top-color: #c62828; }

      p {
        margin: 0;
        font-size: 11.5px;
        color: #526170;
        flex: 1;
        line-height: 1.38;
      }

      button {
        align-self: flex-start;
        border: none;
        border-radius: 4px;
        padding: 5px 10px;
        font-size: 11.5px;
        font-weight: 700;
        background: var(--rs-deep-blue);
        color: #ffffff;
        cursor: pointer;
      }
    }

    .rs-sim-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;

      strong {
        font-size: 12.5px;
        color: #1a2129;
      }
    }

    .rs-sim-badge {
      flex-shrink: 0;
      padding: 1px 6px;
      border-radius: 3px;
      font-size: 9.5px;
      font-weight: 800;
      background: #eef2f5;
      color: #364552;
    }
  `,
})
export class ScenarioSimulatorPanelComponent {
  readonly scenarios = input<SafetyScenarioDefinition[]>([]);
  readonly runScenario = output<string>();
  readonly clearAll = output<void>();
}
