import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UnreadTrackerService } from '../../../core/services/unread-tracker.service';

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="rs-bottom-nav" aria-label="Main navigation">
      <a
        routerLink="/app/map"
        routerLinkActive="is-active"
        class="rs-nav-item"
        aria-label="Location Map"
        data-testid="nav-map"
      >
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--outline" aria-hidden="true">
          <path
            d="M12 21s-6-5.686-6-10a6 6 0 1 1 12 0c0 4.314-6 10-6 10Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
          />
          <circle cx="12" cy="11" r="2.2" fill="none" stroke="currentColor" stroke-width="1.8" />
        </svg>
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--filled" aria-hidden="true">
          <path
            d="M12 2a7 7 0 0 0-7 7c0 4.82 6.08 11.17 6.34 11.43a.93.93 0 0 0 1.32 0C12.92 20.17 19 13.82 19 9a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 14.5 9 2.5 2.5 0 0 1 12 11.5Z"
            fill="currentColor"
          />
        </svg>
      </a>

      <a
        routerLink="/app/messages"
        routerLinkActive="is-active"
        class="rs-nav-item rs-nav-item--msg"
        aria-label="Messages"
        data-testid="nav-messages"
      >
        @if (unread.totalUnread() > 0) {
          <span class="rs-unread-badge" data-testid="nav-unread-badge">
            {{ unread.totalUnread() }}
          </span>
        }
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--outline" aria-hidden="true">
          <path
            d="M20 11.5a8 8 0 0 1-11.53 7.18L4 20l1.34-4.01A8 8 0 1 1 20 11.5Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linejoin="round"
          />
          <circle cx="9" cy="11.5" r="1" fill="currentColor" />
          <circle cx="12" cy="11.5" r="1" fill="currentColor" />
          <circle cx="15" cy="11.5" r="1" fill="currentColor" />
        </svg>
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--filled" aria-hidden="true">
          <path
            d="M12 3a8.5 8.5 0 0 0-7.43 12.64L3.4 19.6a.75.75 0 0 0 .95.95l3.96-1.17A8.5 8.5 0 1 0 12 3Zm-3 9.75a1.1 1.1 0 1 1 1.1-1.1 1.1 1.1 0 0 1-1.1 1.1Zm3 0a1.1 1.1 0 1 1 1.1-1.1 1.1 1.1 0 0 1-1.1 1.1Zm3 0a1.1 1.1 0 1 1 1.1-1.1 1.1 1.1 0 0 1-1.1 1.1Z"
            fill="currentColor"
          />
        </svg>
      </a>

      <a
        routerLink="/app/transactions"
        routerLinkActive="is-active"
        class="rs-nav-item"
        aria-label="Transactions and Profile"
        data-testid="nav-transactions"
      >
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--outline" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8" />
          <circle cx="12" cy="9.5" r="2.7" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path
            d="M7.5 18.2a5.2 5.2 0 0 1 9 0"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
          />
        </svg>
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--filled" aria-hidden="true">
          <path
            d="M12 2.5a9.5 9.5 0 1 0 9.5 9.5A9.51 9.51 0 0 0 12 2.5Zm0 4.2a2.8 2.8 0 1 1-2.8 2.8A2.8 2.8 0 0 1 12 6.7Zm0 12.6a7.2 7.2 0 0 1-5.12-2.15 4.8 4.8 0 0 1 10.24 0A7.2 7.2 0 0 1 12 19.3Z"
            fill="currentColor"
          />
        </svg>
      </a>

      <a
        routerLink="/app/settings"
        routerLinkActive="is-active"
        class="rs-nav-item"
        aria-label="Settings"
        data-testid="nav-settings"
      >
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--outline" aria-hidden="true">
          <path
            d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
          />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
          />
        </svg>
        <svg viewBox="0 0 24 24" class="rs-nav-icon rs-nav-icon--filled" aria-hidden="true">
          <path
            d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.14 7.14 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.49-.42h-3.84a.48.48 0 0 0-.49.42l-.36 2.54a7.14 7.14 0 0 0-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.4.3.61.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54c.04.24.25.42.49.42h3.84c.24 0 .45-.18.49-.42l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96c.22.08.49 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5Z"
            fill="currentColor"
          />
        </svg>
      </a>
    </nav>
  `,
  styles: [
    `
      .rs-bottom-nav {
        position: absolute;
        left: 16px;
        right: 16px;
        bottom: 14px;
        height: 54px;
        border-radius: 16px;
        background: var(--rs-nav-bar-bg);
        box-shadow: var(--rs-shadow-nav);
        display: flex;
        align-items: center;
        justify-content: space-around;
        padding: 0 8px;
        z-index: 600;
      }
      .rs-nav-item {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 44px;
        border-radius: 12px;
        color: #7c8b96;
        transition: color 0.15s ease, transform 0.12s ease;
      }
      .rs-nav-icon {
        width: 24px;
        height: 24px;
      }
      .rs-nav-icon--filled {
        display: none;
      }
      .rs-nav-item.is-active {
        color: #205873;
      }
      .rs-nav-item.is-active .rs-nav-icon--outline {
        display: none;
      }
      .rs-nav-item.is-active .rs-nav-icon--filled {
        display: block;
      }
      .rs-unread-badge {
        position: absolute;
        top: 5px;
        right: 4px;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 999px;
        background: #e85d75;
        color: #ffffff;
        font-size: 10px;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `,
  ],
})
export class BottomNavComponent {
  readonly unread = inject(UnreadTrackerService);
}
