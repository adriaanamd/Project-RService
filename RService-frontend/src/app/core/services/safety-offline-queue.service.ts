import { Injectable, signal } from '@angular/core';
import { TelemetrySample } from '../safety/safety.model';

export interface QueuedManualSos {
  id: string;
  driverId: string;
  lat: number;
  lng: number;
  note?: string;
  teacherCount: number;
  studentCount: number;
  queuedAt: string;
}

const TELEMETRY_QUEUE_KEY = 'rservice_safety_telemetry_queue_v1';
const SOS_QUEUE_KEY = 'rservice_safety_sos_queue_v1';
const MAX_QUEUED_SAMPLES = 250;

@Injectable({ providedIn: 'root' })
export class SafetyOfflineQueueService {
  readonly pendingTelemetry = signal<TelemetrySample[]>(this.readJson<TelemetrySample[]>(TELEMETRY_QUEUE_KEY, []));
  readonly pendingSos = signal<QueuedManualSos[]>(this.readJson<QueuedManualSos[]>(SOS_QUEUE_KEY, []));

  enqueueTelemetry(sample: TelemetrySample): void {
    const next = [...this.pendingTelemetry(), sample].slice(-MAX_QUEUED_SAMPLES);
    this.pendingTelemetry.set(next);
    this.writeJson(TELEMETRY_QUEUE_KEY, next);
  }

  enqueueSos(payload: Omit<QueuedManualSos, 'id' | 'queuedAt'>): QueuedManualSos {
    const item: QueuedManualSos = {
      ...payload,
      id: `qsos-${crypto.randomUUID().slice(0, 8)}`,
      queuedAt: new Date().toISOString(),
    };
    const next = [...this.pendingSos(), item];
    this.pendingSos.set(next);
    this.writeJson(SOS_QUEUE_KEY, next);
    return item;
  }

  drainTelemetry(): TelemetrySample[] {
    const items = this.pendingTelemetry();
    if (items.length === 0) return [];
    this.pendingTelemetry.set([]);
    this.writeJson(TELEMETRY_QUEUE_KEY, []);
    return items;
  }

  drainSos(): QueuedManualSos[] {
    const items = this.pendingSos();
    if (items.length === 0) return [];
    this.pendingSos.set([]);
    this.writeJson(SOS_QUEUE_KEY, []);
    return items;
  }

  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  }

  private writeJson<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota failures
    }
  }
}
