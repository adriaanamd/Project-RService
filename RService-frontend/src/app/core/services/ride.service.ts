import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { RideEvent, RideEventType } from '../models/ride.model';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { OfflineQueueService, QueuedRideEvent } from './offline-queue.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class RideService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly api = inject(ApiClientService);
  private readonly offline = inject(OfflineQueueService);
  private readonly toast = inject(ToastService);

  private readonly remoteEvents = signal<RideEvent[]>([]);

  readonly historyLogs = computed<RideEvent[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    const base = this.api.isConfigured()
      ? this.remoteEvents()
      : this.demo.getRideEventsForUser(user.id);

    const queued: RideEvent[] = this.offline
      .queue()
      .filter((i): i is QueuedRideEvent => i.kind === 'ride_event')
      .map((i) => ({
        id: i.localId,
        studentId: i.studentId,
        driverId: user.id,
        type: i.type,
        note: i.note,
        createdAt: i.clientCreatedAt,
        queuedOffline: true,
      }));
    return [...queued, ...base];
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user && this.api.isConfigured()) {
        void this.refreshRemoteRideEvents();
      } else if (!user && this.api.isConfigured()) {
        this.remoteEvents.set([]);
      }
      if (this.offline.isOnline() && user) {
        void this.flushQueuedEvents();
      }
    });
  }

  async refreshRemoteRideEvents(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<{ events: RideEvent[] }>('rides');
      this.remoteEvents.set(res.events ?? []);
    } catch {
      // Ignore transient ride history fetch errors
    }
  }

  async markEvent(studentId: string, type: RideEventType, note?: string): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    if (!this.offline.isOnline()) {
      this.offline.enqueueRideEvent(studentId, type, note);
      this.toast.show(`Offline: ${type} mark queued for sync`, 'warning');
      return;
    }

    if (!this.api.isConfigured()) {
      const evt = this.demo.markRideEvent(user.id, studentId, type, note);
      const label = type === 'pickup' ? 'Picked up' : type === 'drop' ? 'Dropped off' : 'Marked absent';
      this.toast.show(`${label}: ${evt.studentName}`, 'success');
      return;
    }

    const res = await this.api.request<{ events: RideEvent[] }>('rides', {
      method: 'POST',
      body: { studentId, type, note: note ?? null },
    });
    this.remoteEvents.set(res.events ?? []);
    await this.auth.refreshCurrentProfile();
    this.toast.show(
      type === 'pickup' ? 'Marked Pick Up' : type === 'drop' ? 'Marked Drop' : 'Marked Absent',
      'success',
    );
  }

  async flushQueuedEvents(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;
    const pending = this.offline.queue().filter((i) => i.kind === 'ride_event');
    for (const item of pending) {
      if (item.kind !== 'ride_event') continue;
      if (!this.api.isConfigured()) {
        this.demo.markRideEvent(user.id, item.studentId, item.type, item.note, item.clientCreatedAt);
      } else {
        const res = await this.api.request<{ events: RideEvent[] }>('rides', {
          method: 'POST',
          body: {
            studentId: item.studentId,
            type: item.type,
            note: item.note ?? null,
            clientCreatedAt: item.clientCreatedAt,
          },
        });
        this.remoteEvents.set(res.events ?? []);
      }
      this.offline.remove(item.localId);
    }
  }
}
