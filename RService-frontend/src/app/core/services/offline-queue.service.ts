import { Injectable, signal } from '@angular/core';
import { RideEventType } from '../models/ride.model';

export interface QueuedChatMessage {
  kind: 'message';
  localId: string;
  conversationId: string;
  body: string;
  clientCreatedAt: string;
}

export interface QueuedRideEvent {
  kind: 'ride_event';
  localId: string;
  studentId: string;
  type: RideEventType;
  note?: string;
  clientCreatedAt: string;
}

export type OfflineQueueItem = QueuedChatMessage | QueuedRideEvent;

const STORAGE_KEY = 'rservice_offline_queue_v1';

@Injectable({ providedIn: 'root' })
export class OfflineQueueService {
  readonly isOnline = signal<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  readonly queue = signal<OfflineQueueItem[]>(this.readStorage());

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.isOnline.set(true));
      window.addEventListener('offline', () => this.isOnline.set(false));
    }
  }

  enqueueMessage(conversationId: string, body: string): QueuedChatMessage {
    const item: QueuedChatMessage = {
      kind: 'message',
      localId: `q-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId,
      body,
      clientCreatedAt: new Date().toISOString(),
    };
    this.updateQueue([...this.queue(), item]);
    return item;
  }

  enqueueRideEvent(studentId: string, type: RideEventType, note?: string): QueuedRideEvent {
    const item: QueuedRideEvent = {
      kind: 'ride_event',
      localId: `q-ride-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      studentId,
      type,
      note,
      clientCreatedAt: new Date().toISOString(),
    };
    this.updateQueue([...this.queue(), item]);
    return item;
  }

  remove(localId: string): void {
    this.updateQueue(this.queue().filter((i) => i.localId !== localId));
  }

  clear(): void {
    this.updateQueue([]);
  }

  private updateQueue(next: OfflineQueueItem[]): void {
    this.queue.set(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }

  private readStorage(): OfflineQueueItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueueItem[]) : [];
    } catch {
      return [];
    }
  }
}
