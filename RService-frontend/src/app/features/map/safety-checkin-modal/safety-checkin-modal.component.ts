import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-safety-checkin-modal',
  standalone: true,
  template: `
    @if (open()) {
      <div class="rs-checkin-scrim" role="dialog" aria-modal="true" data-testid="safety-checkin-modal">
        <div class="rs-checkin-card">
          <div class="rs-checkin-badge">AUTO-SOS CHECK-IN</div>
          <h3>Are you and the passengers safe?</h3>
          <p>
            A severe motion or corridor anomaly was detected. If no response is received, an SOS
            alert will automatically notify school administrators with your position and headcount.
          </p>

          <div class="rs-countdown-ring" data-testid="checkin-countdown-value">
            <strong>{{ secondsLeft() }}</strong>
            <span>sec</span>
          </div>

          <div class="rs-checkin-actions">
            <button
              type="button"
              class="rs-btn-safe"
              data-testid="checkin-safe-btn"
              (click)="confirmSafe.emit()"
            >
              I'M SAFE — Cancel SOS
            </button>
            <button
              type="button"
              class="rs-btn-sos"
              data-testid="checkin-sos-now-btn"
              (click)="sendSosNow.emit()"
            >
              Send SOS Now
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .rs-checkin-scrim {
      position: fixed;
      inset: 0;
      z-index: 1200;
      background: rgba(15, 23, 30, 0.72);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .rs-checkin-card {
      width: 100%;
      max-width: 340px;
      background: #ffffff;
      border-radius: 12px;
      padding: 22px 20px;
      text-align: center;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.34);

      h3 {
        margin: 10px 0 6px;
        font-size: 18px;
        color: #1a2129;
      }

      p {
        margin: 0 0 14px;
        font-size: 12.5px;
        color: #51606e;
        line-height: 1.45;
      }
    }

    .rs-checkin-badge {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      background: #fdecec;
      color: #b71c1c;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.05em;
    }

    .rs-countdown-ring {
      width: 84px;
      height: 84px;
      margin: 0 auto 16px;
      border-radius: 50%;
      border: 5px solid #e05252;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-variant-numeric: tabular-nums;

      strong {
        font-size: 28px;
        line-height: 1;
        color: #b71c1c;
      }

      span {
        font-size: 11px;
        color: #6b7682;
      }
    }

    .rs-checkin-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;

      button {
        border: none;
        border-radius: 8px;
        padding: 12px 14px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
      }
    }

    .rs-btn-safe {
      background: #2e9b63;
      color: #ffffff;
    }

    .rs-btn-sos {
      background: #c62828;
      color: #ffffff;
    }
  `,
})
export class SafetyCheckinModalComponent {
  readonly open = input<boolean>(false);
  readonly secondsLeft = input<number>(20);
  readonly confirmSafe = output<void>();
  readonly sendSosNow = output<void>();
}
