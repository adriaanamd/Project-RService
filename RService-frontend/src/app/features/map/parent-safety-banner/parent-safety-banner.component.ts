import { Component, input } from '@angular/core';
import { SafetyIncidentRecord } from '../../../core/safety/safety.model';

@Component({
  selector: 'app-parent-safety-banner',
  standalone: true,
  template: `
    @if (incident(); as active) {
      <div
        class="rs-parent-safety"
        [class.is-resolved]="active.status === 'resolved'"
        role="alert"
        data-testid="parent-safety-banner"
      >
        <strong>
          {{
            active.status === 'resolved'
              ? 'Safety Alert Resolved'
              : active.status === 'dispatched'
                ? 'Assistance Dispatched'
                : 'Safety Check In Progress'
          }}
        </strong>
        <p>
          RService coordinators are handling a safety alert for {{ active.driverName }}'s shuttle
          {{ active.corridorContext.corridorName ? 'near ' + active.corridorContext.corridorName : '' }}.
        </p>
      </div>
    }
  `,
  styles: `
    .rs-parent-safety {
      position: absolute;
      left: 12px;
      right: 12px;
      top: 52px;
      z-index: 430;
      background: #fff5f5;
      border: 1px solid #e05252;
      border-left: 4px solid #c62828;
      border-radius: 6px;
      padding: 9px 12px;
      color: #691414;
      box-shadow: 0 6px 16px rgba(15, 38, 52, 0.16);

      strong {
        font-size: 12px;
        display: block;
      }

      p {
        margin: 2px 0 0;
        font-size: 11.5px;
        line-height: 1.35;
      }

      &.is-resolved {
        background: #eefaf2;
        border-color: #64c78e;
        border-left-color: #2e9b63;
        color: #184e31;
      }
    }
  `,
})
export class ParentSafetyBannerComponent {
  readonly incident = input<SafetyIncidentRecord | null>(null);
}
