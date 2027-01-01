import { Component, effect, input, output, signal } from '@angular/core';

export type LegalTab = 'terms' | 'privacy';

@Component({
  selector: 'app-privacy-consent-modal',
  standalone: true,
  template: `
    @if (open()) {
      <div
        class="rs-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legal-modal-title"
        data-testid="legal-modal"
        (click)="closed.emit()"
      >
        <div class="rs-modal-card" (click)="$event.stopPropagation()">
          <div class="rs-legal-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'terms'"
              [class.is-active]="activeTab() === 'terms'"
              data-testid="legal-tab-terms"
              (click)="activeTab.set('terms')"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="activeTab() === 'privacy'"
              [class.is-active]="activeTab() === 'privacy'"
              data-testid="legal-tab-privacy"
              (click)="activeTab.set('privacy')"
            >
              Data Privacy
            </button>
          </div>

          <div class="rs-legal-scroll">
            @if (activeTab() === 'terms') {
              <h3 id="legal-modal-title">Terms &amp; Conditions of Use</h3>
              <p class="rs-version-meta">Version 2027.1 · Regional Science High School III</p>

              <ol class="rs-terms-list">
                <li>
                  <strong>Eligibility &amp; Minor Consent.</strong> RService is intended for RSHS III
                  students, school transport drivers, and approved parents or legal guardians. Users
                  under 18 must provide a parent or guardian name and obtain their approval before
                  using live location features.
                </li>
                <li>
                  <strong>Account Security &amp; Access Codes.</strong> You agree to provide accurate
                  account details and safeguard your password, <em>Service Code</em>, and
                  <em>User Code</em>. Impersonation, false role claims, sharing access codes with
                  unauthorized parties, or attempting to escalate privileges is strictly prohibited.
                </li>
                <li>
                  <strong>Live Location Disclaimer.</strong> Live GPS updates operate only while
                  location sharing is switched on. Signal dropouts along Kalayaan mountain roads or
                  device power settings may delay or degrade accuracy. RService is a monitoring aid
                  and does not replace emergency services.
                </li>
                <li>
                  <strong>Acceptable Conduct, Messaging &amp; Ride Logs.</strong> Service Chat and
                  direct messages must remain respectful and transport-related. Students should send
                  timely absence notices when not riding, and drivers must record Pick Up and Drop
                  marks truthfully.
                </li>
                <li>
                  <strong>Service Capacity &amp; Off-App Agreements.</strong> Vehicle seating limits
                  are enforced per service. Fare arrangements, monthly rates, and physical transport
                  compliance remain directly between passengers, families, and operators.
                </li>
                <li>
                  <strong>Termination &amp; Account Erasure.</strong> Violations of these Terms may
                  result in removal from a service or account suspension. You may leave a service or
                  permanently delete your account at any time in Settings.
                </li>
              </ol>
            } @else {
              <h3 id="legal-modal-title">Data Privacy Act of 2012 Notice</h3>
              <p class="rs-version-meta">Republic Act No. 10173 Compliance</p>
              <p>
                RService collects your name, role, service assignment, ride logs, and live GPS
                coordinates only while location sharing is enabled. No historical location trails
                are stored.
              </p>
              <ul>
                <li><strong>Students</strong> can view only their assigned driver's location.</li>
                <li><strong>Drivers</strong> can view only students assigned to their service.</li>
                <li><strong>Parents</strong> can view only linked children approved by the student.</li>
                <li>You may disable sharing or delete your account &amp; data anytime in Settings.</li>
              </ul>
            }
          </div>

          <button
            type="button"
            class="rs-btn-gradient"
            data-testid="legal-modal-close"
            (click)="closed.emit()"
          >
            Close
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
        background: rgba(13, 30, 42, 0.58);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        z-index: 2000;
      }
      .rs-modal-card {
        width: 100%;
        max-width: 390px;
        max-height: 82dvh;
        background: #ffffff;
        color: #1a2129;
        border-radius: 14px;
        padding: 16px 18px 18px;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .rs-legal-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
        background: #eef4f8;
        padding: 4px;
        border-radius: 8px;
      }
      .rs-legal-tabs button {
        border: none;
        border-radius: 6px;
        padding: 8px 6px;
        font-size: 12px;
        font-weight: 700;
        color: #4f606e;
        background: transparent;
        cursor: pointer;
      }
      .rs-legal-tabs button.is-active {
        background: #205873;
        color: #ffffff;
      }
      .rs-legal-scroll {
        overflow-y: auto;
        padding-right: 4px;
      }
      .rs-legal-scroll h3 {
        margin: 0 0 2px;
        font-size: 16px;
        color: #205873;
      }
      .rs-version-meta {
        margin: 0 0 10px;
        font-size: 11px;
        font-weight: 600;
        color: #6d7b88;
      }
      .rs-legal-scroll p,
      .rs-legal-scroll li {
        font-size: 12.5px;
        line-height: 1.5;
        color: #3a4652;
      }
      .rs-terms-list,
      .rs-legal-scroll ul {
        margin: 0;
        padding-left: 18px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
    `,
  ],
})
export class PrivacyConsentModalComponent {
  readonly open = input(false);
  readonly initialTab = input<LegalTab>('terms');
  readonly closed = output<void>();

  readonly activeTab = signal<LegalTab>('terms');

  constructor() {
    effect(() => {
      if (this.open()) {
        this.activeTab.set(this.initialTab());
      }
    });
  }
}
