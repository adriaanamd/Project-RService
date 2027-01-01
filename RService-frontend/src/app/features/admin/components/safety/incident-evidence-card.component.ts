import { Component, input } from '@angular/core';
import { HeuristicSignal } from '../../../../core/safety/safety.model';

@Component({
  selector: 'app-incident-evidence-card',
  standalone: true,
  template: `
    <div class="rs-ev-wrap" data-testid="incident-evidence-card">
      <div class="rs-score-meter">
        <div class="rs-score-head">
          <span>Composite Heuristic Risk Score</span>
          <strong class="rs-num-tabular" [class.is-sos]="riskScore() >= 70 && !brakingOnlyCapped()">
            {{ riskScore() }} / 100
          </strong>
        </div>
        <div class="rs-score-track">
          <div
            class="rs-score-fill"
            [class.is-sos]="riskScore() >= 70 && !brakingOnlyCapped()"
            [class.is-warn]="riskScore() < 70 || brakingOnlyCapped()"
            [style.width.%]="riskScore()"
          ></div>
          <span class="rs-sos-marker" title="SOS threshold: 70"></span>
        </div>
        <div class="rs-score-legend rs-num-tabular">
          <span>0 Normal</span>
          <span>22 Warning</span>
          <span>70 SOS Threshold</span>
          <span>100</span>
        </div>
      </div>

      @if (brakingOnlyCapped()) {
        <div class="rs-guardrail-pill" data-testid="braking-guardrail-badge">
          Braking-Only Safety Guardrail Active · Score capped at 69 — Sudden braking never auto-sends SOS.
        </div>
      }

      <div class="rs-signal-list">
        @for (sig of evidence(); track sig.type + sig.timestamp) {
          <div class="rs-signal-row" [class.can-sos]="sig.canEscalateToSos">
            <div class="rs-signal-top">
              <strong>{{ sig.label }}</strong>
              <span class="rs-sig-pts rs-num-tabular">+{{ sig.scoreContribution }} pts</span>
            </div>
            <p>{{ sig.reason }}</p>
            <div class="rs-signal-meta rs-num-tabular">
              <span>Measured: {{ sig.measuredValue }} {{ sig.unit }}</span>
              <span>Threshold: {{ sig.thresholdValue }} {{ sig.unit }}</span>
              <span>{{ sig.canEscalateToSos ? 'SOS-capable' : 'Warning-only' }}</span>
            </div>
          </div>
        } @empty {
          <p class="rs-ev-empty">No heuristic signals attached (manual trigger or pending telemetry).</p>
        }
      </div>
    </div>
  `,
  styles: `
    .rs-score-meter {
      border: 1px solid #e2e6ea;
      border-radius: 6px;
      padding: 12px;
      background: #f8fafb;
      margin-bottom: 10px;
    }

    .rs-score-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      font-size: 12px;
      font-weight: 700;
      color: #425260;

      strong {
        font-size: 15px;
        color: #b56c00;

        &.is-sos {
          color: #b71c1c;
        }
      }
    }

    .rs-score-track {
      position: relative;
      height: 10px;
      border-radius: 999px;
      background: #e4e9ee;
      overflow: visible;
    }

    .rs-score-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.25s ease;

      &.is-warn {
        background: #f2b705;
      }

      &.is-sos {
        background: #c62828;
      }
    }

    .rs-sos-marker {
      position: absolute;
      left: 70%;
      top: -3px;
      bottom: -3px;
      width: 2px;
      background: #1a2129;
    }

    .rs-score-legend {
      display: flex;
      justify-content: space-between;
      margin-top: 6px;
      font-size: 10px;
      color: #6f7c89;
    }

    .rs-guardrail-pill {
      padding: 8px 10px;
      margin-bottom: 10px;
      border-radius: 6px;
      background: #fff8e1;
      border: 1px solid #f2b705;
      color: #614100;
      font-size: 12px;
      font-weight: 700;
    }

    .rs-signal-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .rs-signal-row {
      border: 1px solid #e2e6ea;
      border-left: 3px solid #d98200;
      border-radius: 5px;
      padding: 9px 11px;
      background: #ffffff;

      &.can-sos {
        border-left-color: #c62828;
      }

      p {
        margin: 4px 0 6px;
        font-size: 12px;
        color: #465564;
        line-height: 1.4;
      }
    }

    .rs-signal-top {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      align-items: center;
      font-size: 12.5px;
      color: #1a2129;
    }

    .rs-sig-pts {
      font-size: 11px;
      font-weight: 700;
      color: var(--rs-deep-blue);
    }

    .rs-signal-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 10.5px;
      color: #6c7986;
    }

    .rs-ev-empty {
      margin: 0;
      font-size: 12px;
      color: #6c7986;
    }
  `,
})
export class IncidentEvidenceCardComponent {
  readonly riskScore = input<number>(0);
  readonly brakingOnlyCapped = input<boolean>(false);
  readonly evidence = input<HeuristicSignal[]>([]);
}
