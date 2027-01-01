import { Component, OnDestroy, input, output, signal } from '@angular/core';

@Component({
  selector: 'app-safety-sos-hud',
  standalone: true,
  template: `
    <div class="rs-safety-hud" data-testid="safety-sos-hud">
      @if (brakingWarning()) {
        <div class="rs-brake-banner" role="status" data-testid="braking-warning-banner">
          <strong>Warning Only · Sudden Braking</strong>
          <span>No SOS triggered — coordinators received an advisory.</span>
          <button type="button" (click)="dismissBraking.emit()" aria-label="Dismiss warning">✕</button>
        </div>
      }

      <div class="rs-safety-bar">
        <button
          type="button"
          class="rs-safety-status-chip"
          [class.is-warning]="brakingWarning() !== null"
          data-testid="safety-manifest-btn"
          (click)="openManifest.emit()"
        >
          <span class="rs-safety-dot"></span>
          <span>Safety · {{ occupantTotal() }} onboard</span>
        </button>

        <button
          type="button"
          class="rs-sos-hold-btn"
          [class.is-holding]="holding()"
          data-testid="mobile-sos-btn"
          aria-label="Hold 1.5 seconds to send emergency SOS"
          (pointerdown)="startHold()"
          (pointerup)="cancelHold()"
          (pointerleave)="cancelHold()"
          (pointercancel)="cancelHold()"
          (keydown.enter)="triggerImmediate()"
        >
          <span class="rs-sos-fill" [style.width.%]="progressPct()"></span>
          <span class="rs-sos-label">{{ holding() ? 'HOLD SOS…' : 'SOS' }}</span>
        </button>
      </div>
    </div>
  `,
  styles: `
    .rs-safety-hud {
      position: absolute;
      left: 12px;
      right: 12px;
      bottom: 132px;
      z-index: 420;
      display: flex;
      flex-direction: column;
      gap: 8px;
      pointer-events: none;
    }

    .rs-brake-banner {
      pointer-events: auto;
      background: #fff8e1;
      border: 1px solid #f2b705;
      border-left: 4px solid #d98200;
      color: #5c3d00;
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 11.5px;
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 2px 8px;
      box-shadow: 0 4px 12px rgba(15, 38, 52, 0.14);

      strong {
        font-size: 12px;
      }

      span {
        grid-column: 1;
        color: #705000;
      }

      button {
        grid-column: 2;
        grid-row: 1 / 3;
        border: none;
        background: transparent;
        color: #705000;
        font-size: 13px;
        cursor: pointer;
        padding: 0 4px;
      }
    }

    .rs-safety-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .rs-safety-status-chip {
      pointer-events: auto;
      border: 1px solid rgba(32, 88, 115, 0.22);
      background: rgba(255, 255, 255, 0.94);
      color: var(--rs-deep-blue);
      border-radius: 999px;
      padding: 6px 11px;
      font-size: 11.5px;
      font-weight: 700;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(15, 38, 52, 0.14);

      &.is-warning {
        border-color: #d98200;
        background: #fff9e6;
        color: #705000;
      }
    }

    .rs-safety-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #2e9b63;
    }

    .rs-sos-hold-btn {
      pointer-events: auto;
      position: relative;
      overflow: hidden;
      border: none;
      border-radius: 999px;
      background: #c62828;
      color: #ffffff;
      min-width: 76px;
      height: 36px;
      padding: 0 14px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.04em;
      cursor: pointer;
      box-shadow: 0 4px 14px rgba(198, 40, 40, 0.38);
      user-select: none;
      touch-action: none;

      &.is-holding {
        transform: scale(0.97);
      }
    }

    .rs-sos-fill {
      position: absolute;
      inset: 0 auto 0 0;
      background: rgba(255, 255, 255, 0.28);
      transition: width 0.06s linear;
    }

    .rs-sos-label {
      position: relative;
      z-index: 1;
    }
  `,
})
export class SafetySosHudComponent implements OnDestroy {
  readonly occupantTotal = input<number>(1);
  readonly brakingWarning = input<string | null>(null);
  readonly sosTriggered = output<void>();
  readonly openManifest = output<void>();
  readonly dismissBraking = output<void>();

  readonly holding = signal(false);
  readonly progressPct = signal(0);

  private holdTimer: ReturnType<typeof setInterval> | null = null;
  private holdStartedAt = 0;
  private readonly holdDurationMs = 1500;

  startHold(): void {
    this.cancelHold();
    this.holding.set(true);
    this.holdStartedAt = Date.now();
    this.holdTimer = setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - this.holdStartedAt) / this.holdDurationMs) * 100));
      this.progressPct.set(pct);
      if (pct >= 100) {
        this.cancelHold();
        this.sosTriggered.emit();
      }
    }, 50);
  }

  cancelHold(): void {
    if (this.holdTimer) {
      clearInterval(this.holdTimer);
      this.holdTimer = null;
    }
    this.holding.set(false);
    this.progressPct.set(0);
  }

  triggerImmediate(): void {
    this.cancelHold();
    this.sosTriggered.emit();
  }

  ngOnDestroy(): void {
    this.cancelHold();
  }
}
