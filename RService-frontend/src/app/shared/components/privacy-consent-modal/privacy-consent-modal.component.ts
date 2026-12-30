import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-privacy-consent-modal',
  standalone: true,
  template: `
    @if (open()) {
      <div class="rs-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
        <div class="rs-modal-card">
          <h3 id="privacy-title">Data Privacy Act of 2012 Notice</h3>
          <p>
            RService collects your name, role, service assignment, ride logs, and live GPS location
            only while sharing is enabled. No historical location trails are stored.
          </p>
          <ul>
            <li>Students see only their assigned driver.</li>
            <li>Drivers see only students assigned to their service.</li>
            <li>Parents see only children whose link request has been approved.</li>
            <li>You may turn off location sharing or delete your account anytime in Settings.</li>
          </ul>
          <button type="button" class="rs-btn-gradient" (click)="closed.emit()">
            I Understand
          </button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .rs-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(13, 30, 42, 0.56);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        z-index: 2000;
      }
      .rs-modal-card {
        width: 100%;
        max-width: 380px;
        background: #ffffff;
        border-radius: 14px;
        padding: 22px;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.25);
      }
      .rs-modal-card h3 {
        margin: 0 0 10px;
        font-size: 17px;
        color: #205873;
      }
      .rs-modal-card p,
      .rs-modal-card li {
        font-size: 13px;
        line-height: 1.5;
        color: #3f4b56;
      }
      .rs-modal-card ul {
        margin: 0 0 16px;
        padding-left: 18px;
      }
    `,
  ],
})
export class PrivacyConsentModalComponent {
  readonly open = input(false);
  readonly closed = output<void>();
}
