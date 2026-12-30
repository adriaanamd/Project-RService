import { Component, inject } from '@angular/core';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-google-coming-soon-btn',
  standalone: true,
  template: `
    <button
      type="button"
      class="rs-google-btn"
      data-testid="google-coming-soon-btn"
      (click)="onGoogleClick()"
    >
      <svg class="rs-google-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      <span>Continue with Google</span>
      <span class="rs-soon-badge">Coming Soon</span>
    </button>
  `,
  styles: [
    `
      .rs-google-btn {
        width: 100%;
        height: 42px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        border: 1px solid #d5e3f1;
        border-radius: 6px;
        background: #eef4fb;
        color: #2d4356;
        font-size: 13px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .rs-google-btn:hover {
        background: #e3edf9;
      }
      .rs-google-icon {
        width: 17px;
        height: 17px;
        flex-shrink: 0;
      }
      .rs-soon-badge {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.03em;
        padding: 2px 7px;
        border-radius: 999px;
        background: #dce8f6;
        color: #205873;
        text-transform: uppercase;
      }
    `,
  ],
})
export class GoogleComingSoonBtnComponent {
  private readonly toast = inject(ToastService);

  onGoogleClick(): void {
    this.toast.show('Google Login is coming soon! Please use Email & Password for now.', 'info');
  }
}
