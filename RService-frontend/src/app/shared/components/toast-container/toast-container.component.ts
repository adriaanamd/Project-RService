import { Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  template: `
    <div class="rs-toast-stack" aria-live="polite">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="rs-toast"
          [class.rs-toast--success]="toast.kind === 'success'"
          [class.rs-toast--warning]="toast.kind === 'warning'"
          [class.rs-toast--error]="toast.kind === 'error'"
          (click)="toastService.dismiss(toast.id)"
        >
          <span>{{ toast.text }}</span>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .rs-toast-stack {
        position: fixed;
        top: 14px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: min(390px, calc(100vw - 24px));
        pointer-events: none;
      }
      .rs-toast {
        pointer-events: auto;
        cursor: pointer;
        padding: 11px 15px;
        border-radius: 10px;
        background: #205873;
        color: #ffffff;
        font-size: 13px;
        font-weight: 500;
        box-shadow: 0 10px 24px rgba(10, 28, 40, 0.24);
        border-left: 4px solid #ffc30b;
      }
      .rs-toast--success {
        background: #1d5d4b;
        border-left-color: #64c78e;
      }
      .rs-toast--warning {
        background: #4e4219;
        border-left-color: #ffc30b;
      }
      .rs-toast--error {
        background: #7c2424;
        border-left-color: #ff8e8e;
      }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toastService = inject(ToastService);
}
