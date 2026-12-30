import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  template: `
    @if (open()) {
      <div class="rs-modal-backdrop" role="dialog" aria-modal="true" (click)="cancelled.emit()">
        <div class="rs-modal-card" (click)="$event.stopPropagation()">
          <h3>{{ title() }}</h3>
          <p>{{ message() }}</p>
          <div class="rs-modal-btns">
            <button type="button" class="rs-cancel-btn" (click)="cancelled.emit()">
              {{ cancelLabel() }}
            </button>
            <button
              type="button"
              class="rs-confirm-btn"
              [class.is-danger]="danger()"
              data-testid="confirm-modal-accept"
              (click)="confirmed.emit()"
            >
              {{ confirmLabel() }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .rs-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(12, 26, 36, 0.56);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        z-index: 2100;
      }
      .rs-modal-card {
        width: 100%;
        max-width: 340px;
        background: #ffffff;
        color: #1a2129;
        border-radius: 14px;
        padding: 18px;
      }
      h3 {
        margin: 0 0 8px;
        font-size: 16px;
        color: #205873;
      }
      p {
        margin: 0 0 16px;
        font-size: 13px;
        line-height: 1.45;
        color: #4b5560;
      }
      .rs-modal-btns {
        display: flex;
        gap: 8px;
      }
      .rs-cancel-btn {
        padding: 0 14px;
        height: 42px;
        border: 1px solid #d5dde3;
        border-radius: 6px;
        background: #ffffff;
        cursor: pointer;
      }
      .rs-confirm-btn {
        flex: 1;
        height: 42px;
        border: none;
        border-radius: 6px;
        background: var(--rs-primary-gradient);
        color: #ffffff;
        font-weight: 700;
        cursor: pointer;
      }
      .rs-confirm-btn.is-danger {
        background: var(--rs-danger-red);
      }
    `,
  ],
})
export class ConfirmModalComponent {
  readonly open = input(false);
  readonly title = input('Confirm Action');
  readonly message = input('');
  readonly confirmLabel = input('Confirm');
  readonly cancelLabel = input('Cancel');
  readonly danger = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();
}
