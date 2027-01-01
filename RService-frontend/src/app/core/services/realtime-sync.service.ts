import { Injectable, OnDestroy, inject, signal } from '@angular/core';
import { ApiClientService } from './api-client.service';

interface SyncPulseResponse {
  latestAt: string | null;
  changed: boolean;
  serverTime: string;
}

@Injectable({ providedIn: 'root' })
export class RealtimeSyncService implements OnDestroy {
  private readonly api = inject(ApiClientService);
  private timerId: ReturnType<typeof setInterval> | null = null;
  private lastSeenAt: string | null = null;
  private inFlight = false;

  readonly connected = signal(false);
  readonly lastPulseAt = signal<string | null>(null);

  subscribe(onChange: () => void, intervalMs = 4000): void {
    if (!this.api.isConfigured() || this.timerId) return;
    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) return;

    const poll = async () => {
      if (this.inFlight || !this.api.session()) return;
      this.inFlight = true;
      try {
        const res = await this.api.request<SyncPulseResponse>('sync', {
          method: 'GET',
          query: this.lastSeenAt ? { since: this.lastSeenAt } : undefined,
        });
        this.connected.set(true);
        if (res.latestAt && res.changed) {
          const hadCursor = this.lastSeenAt !== null;
          this.lastSeenAt = res.latestAt;
          this.lastPulseAt.set(res.serverTime);
          if (hadCursor) {
            onChange();
          }
        } else if (res.latestAt && !this.lastSeenAt) {
          this.lastSeenAt = res.latestAt;
        }
      } catch {
        this.connected.set(false);
      } finally {
        this.inFlight = false;
      }
    };

    void poll();
    this.timerId = setInterval(() => {
      void poll();
    }, intervalMs);
  }

  async unsubscribe(): Promise<void> {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.lastSeenAt = null;
    this.connected.set(false);
  }

  ngOnDestroy(): void {
    void this.unsubscribe();
  }
}
