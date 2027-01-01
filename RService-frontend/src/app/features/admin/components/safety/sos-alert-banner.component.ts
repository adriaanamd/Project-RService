import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { SafetyIncidentRecord } from '../../../../core/safety/safety.model';

@Component({
  selector: 'app-sos-alert-banner',
  standalone: true,
  imports: [DatePipe],
  template: `
    @if (incidents().length > 0) {
      @let primary = incidents()[0];
      <div class="rs-sos-banner" role="alert" data-testid="global-sos-banner">
        <div class="rs-sos-pulse" aria-hidden="true"></div>
        <div class="rs-sos-copy">
          <strong>
            SOS ACTIVE · {{ incidents().length }}
            {{ incidents().length === 1 ? 'Incident' : 'Incidents' }} ·
            {{ primary.occupants.total }} Occupants at Risk
          </strong>
          <span>
            {{ primary.driverName }}
            ({{ primary.occupants.students }} students, {{ primary.occupants.teachers }} teacher(s),
            {{ primary.occupants.driver }} driver)
            @if (primary.corridorContext.corridorName) {
              · {{ primary.corridorContext.corridorName }}
            }
            · {{ primary.detectedAt | date: 'shortTime' }}
          </span>
        </div>
        <div class="rs-sos-actions">
          <button
            type="button"
            class="rs-sos-ack"
            data-testid="banner-ack-sos-btn"
            (click)="acknowledge.emit(primary.id)"
          >
            Acknowledge
          </button>
          <button
            type="button"
            class="rs-sos-open"
            data-testid="banner-open-safety-btn"
            (click)="openIncident.emit(primary.id)"
          >
            Open Safety Center
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .rs-sos-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      margin-bottom: 16px;
      border-radius: 6px;
      background: #9e1c1c;
      color: #ffffff;
      border: 1px solid #7f1414;
      box-shadow: 0 6px 18px rgba(158, 28, 28, 0.28);
      flex-wrap: wrap;
    }

    .rs-sos-pulse {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #ffcf4d;
      flex-shrink: 0;
      box-shadow: 0 0 0 0 rgba(255, 207, 77, 0.7);
      animation: rsPulse 1.4s infinite;
    }

    @keyframes rsPulse {
      0% { box-shadow: 0 0 0 0 rgba(255, 207, 77, 0.75); }
      70% { box-shadow: 0 0 0 10px rgba(255, 207, 77, 0); }
      100% { box-shadow: 0 0 0 0 rgba(255, 207, 77, 0); }
    }

    .rs-sos-copy {
      flex: 1 1 260px;
      min-width: 0;

      strong {
        display: block;
        font-size: 13.5px;
        letter-spacing: 0.01em;
      }

      span {
        display: block;
        font-size: 12px;
        color: #ffe6e6;
        margin-top: 2px;
      }
    }

    .rs-sos-actions {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;

      button {
        border: none;
        border-radius: 4px;
        padding: 7px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
    }

    .rs-sos-ack {
      background: #ffffff;
      color: #8f1616;
    }

    .rs-sos-open {
      background: #ffcf4d;
      color: #1c242b;
    }
  `,
})
export class SosAlertBannerComponent {
  readonly incidents = input<SafetyIncidentRecord[]>([]);
  readonly acknowledge = output<string>();
  readonly openIncident = output<string>();
}
