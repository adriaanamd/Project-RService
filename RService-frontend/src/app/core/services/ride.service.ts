import { Injectable, computed, effect, inject } from '@angular/core';
import { RideEvent, RideEventType } from '../models/ride.model';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { OfflineQueueService } from './offline-queue.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class RideService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly supabase = inject(SupabaseService);
  private readonly offline = inject(OfflineQueueService);
  private readonly toast = inject(ToastService);

  readonly historyLogs = computed<RideEvent[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    const base = this.demo.getRideEventsForUser(user.id);
    const queued: RideEvent[] = this.offline
      .queue()
      .filter((i) => i.kind === 'ride_event')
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
      if (this.offline.isOnline() && this.auth.currentUser()) {
        void this.flushQueuedEvents();
      }
    });
  }

  async markEvent(studentId: string, type: RideEventType, note?: string): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    if (!this.offline.isOnline()) {
      this.offline.enqueueRideEvent(studentId, type, note);
      this.toast.show(`Offline: ${type} mark queued for sync`, 'warning');
      return;
    }

    if (!this.supabase.isConfigured() || !this.supabase.client) {
      const evt = this.demo.markRideEvent(user.id, studentId, type, note);
      const label = type === 'pickup' ? 'Picked up' : type === 'drop' ? 'Dropped off' : 'Marked absent';
      this.toast.show(`${label}: ${evt.studentName}`, 'success');
      return;
    }

    const { error } = await this.supabase.client.rpc('mark_ride_event', {
      p_student_id: studentId,
      p_type: type,
      p_note: note ?? null,
    });
    if (error) throw new Error(error.message);
  }

  async flushQueuedEvents(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;
    const pending = this.offline.queue().filter((i) => i.kind === 'ride_event');
    for (const item of pending) {
      if (item.kind !== 'ride_event') continue;
      if (!this.supabase.isConfigured() || !this.supabase.client) {
        this.demo.markRideEvent(user.id, item.studentId, item.type, item.note, item.clientCreatedAt);
      } else {
        await this.supabase.client.rpc('mark_ride_event', {
          p_student_id: item.studentId,
          p_type: item.type,
          p_note: item.note ?? null,
          p_client_created_at: item.clientCreatedAt,
        });
      }
      this.offline.remove(item.localId);
    }
  }
}
