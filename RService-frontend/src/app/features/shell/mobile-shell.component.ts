import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { OfflineQueueService } from '../../core/services/offline-queue.service';
import { BottomNavComponent } from '../../shared/components/bottom-nav/bottom-nav.component';

@Component({
  selector: 'app-mobile-shell',
  standalone: true,
  imports: [RouterOutlet, BottomNavComponent],
  template: `
    <div class="rs-mobile-viewport">
      <div class="rs-phone-shell rs-app-shell">
        @if (!offline.isOnline() || offline.queue().length > 0) {
          <div class="rs-offline-bar" data-testid="offline-banner">
            @if (!offline.isOnline()) {
              Offline mode — actions queued ({{ offline.queue().length }})
            } @else {
              Syncing {{ offline.queue().length }} queued update(s)...
            }
          </div>
        }
        <div class="rs-app-body">
          <router-outlet />
        </div>
        <app-bottom-nav />
      </div>
    </div>
  `,
  styles: [
    `
      .rs-app-shell {
        position: relative;
      }
      .rs-offline-bar {
        background: #ffc30b;
        color: #1a2d3a;
        font-size: 11.5px;
        font-weight: 700;
        text-align: center;
        padding: 5px 10px;
        flex-shrink: 0;
      }
      .rs-app-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
      }
    `,
  ],
})
export class MobileShellComponent {
  readonly offline = inject(OfflineQueueService);
}
