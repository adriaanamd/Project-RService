import { Injectable, OnDestroy, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { TelemetrySample } from '../safety/safety.model';

const MAX_RING_SAMPLES = 90;
const RING_TTL_MS = 10 * 60 * 1000;

/**
 * Cross-platform telemetry collector.
 * Operates completely independently of Apple Crash Detection / proprietary chips:
 * uses standard GPS position/speed/heading samples and optionally blends
 * DeviceMotionEvent linear acceleration when available on the browser/device.
 */
@Injectable({ providedIn: 'root' })
export class SafetyTelemetryCollectorService implements OnDestroy {
  private readonly samples = signal<TelemetrySample[]>([]);
  private lastOptionalAccelMps2: number | null = null;
  private motionListenerActive = false;

  readonly bufferSize = () => this.samples().length;
  readonly hasMotionEnhancement = signal(false);

  private readonly handleMotion = (event: DeviceMotionEvent): void => {
    const acc = event.acceleration ?? event.accelerationIncludingGravity;
    if (!acc) return;
    const x = acc.x ?? 0;
    const y = acc.y ?? 0;
    const z = acc.z ?? 0;
    const magnitude = Math.hypot(x, y, z);
    // Subtract ~9.81 m/s^2 gravity when falling back to accelerationIncludingGravity
    this.lastOptionalAccelMps2 = event.acceleration ? magnitude : Math.max(0, magnitude - 9.81);
    this.hasMotionEnhancement.set(true);
  };

  detectPlatformLabel(): string {
    if (Capacitor.isNativePlatform()) {
      return Capacitor.getPlatform() === 'ios' ? 'ios-capacitor' : 'android-capacitor';
    }
    if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
      return 'android-web';
    }
    return 'web-pwa';
  }

  startOptionalMotionSensor(): void {
    if (this.motionListenerActive || typeof window === 'undefined') return;
    if (!('DeviceMotionEvent' in window)) return;
    try {
      window.addEventListener('devicemotion', this.handleMotion, { passive: true });
      this.motionListenerActive = true;
    } catch {
      // Optional enhancement only — silently stay pure GPS
    }
  }

  stopOptionalMotionSensor(): void {
    if (!this.motionListenerActive || typeof window === 'undefined') return;
    window.removeEventListener('devicemotion', this.handleMotion);
    this.motionListenerActive = false;
  }

  pushSample(input: Omit<TelemetrySample, 'accelMps2' | 'devicePlatform'> & { accelMps2?: number | null }): TelemetrySample[] {
    const sample: TelemetrySample = {
      ...input,
      accelMps2: input.accelMps2 ?? this.lastOptionalAccelMps2,
      devicePlatform: this.detectPlatformLabel(),
    };
    const nowMs = Date.parse(sample.recordedAt) || Date.now();
    const next = [...this.samples(), sample]
      .filter((s) => nowMs - Date.parse(s.recordedAt) <= RING_TTL_MS)
      .slice(-MAX_RING_SAMPLES);
    this.samples.set(next);
    return next;
  }

  getRingBuffer(): TelemetrySample[] {
    return [...this.samples()];
  }

  clearBuffer(): void {
    this.samples.set([]);
    this.lastOptionalAccelMps2 = null;
  }

  ngOnDestroy(): void {
    this.stopOptionalMotionSensor();
  }
}
