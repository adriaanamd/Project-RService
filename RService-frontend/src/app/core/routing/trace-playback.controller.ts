import { computed, signal } from '@angular/core';
import { BmsspTraceEvent } from './bmssp/bmssp.types';

/**
 * Signal-based playback controller for stepping through recorded BMSSP
 * execution trace events (`find_pivots`, `pull`, `base_case`, `batch_prepend`, `complete`).
 */
export class TracePlaybackController {
  readonly events = signal<readonly BmsspTraceEvent[]>([]);
  readonly currentIndex = signal<number>(-1);
  readonly isPlaying = signal(false);
  readonly speedMs = signal(380);

  readonly totalSteps = computed(() => this.events().length);
  readonly currentEvent = computed<BmsspTraceEvent | null>(() => {
    const idx = this.currentIndex();
    const list = this.events();
    if (idx < 0 || idx >= list.length) return null;
    return list[idx];
  });

  readonly progressPct = computed(() => {
    const total = this.totalSteps();
    const idx = this.currentIndex();
    if (total === 0 || idx < 0) return 0;
    return Math.min(100, Math.round(((idx + 1) / total) * 100));
  });

  private timerId: ReturnType<typeof setInterval> | null = null;

  load(trace: readonly BmsspTraceEvent[]): void {
    this.pause();
    this.events.set(trace);
    this.currentIndex.set(trace.length > 0 ? 0 : -1);
  }

  play(): void {
    if (this.events().length === 0 || this.isPlaying()) return;
    if (this.currentIndex() >= this.events().length - 1) {
      this.currentIndex.set(0);
    }
    this.isPlaying.set(true);
    this.timerId = setInterval(() => {
      const next = this.currentIndex() + 1;
      if (next >= this.events().length) {
        this.pause();
      } else {
        this.currentIndex.set(next);
      }
    }, this.speedMs());
  }

  pause(): void {
    this.isPlaying.set(false);
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  togglePlay(): void {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  stepForward(): void {
    this.pause();
    const max = this.events().length - 1;
    if (max < 0) return;
    this.currentIndex.update((i) => Math.min(max, i + 1));
  }

  stepBack(): void {
    this.pause();
    if (this.events().length === 0) return;
    this.currentIndex.update((i) => Math.max(0, i - 1));
  }

  seek(index: number): void {
    this.pause();
    const max = this.events().length - 1;
    if (max < 0) return;
    this.currentIndex.set(Math.max(0, Math.min(max, Math.floor(index))));
  }

  reset(): void {
    this.pause();
    this.currentIndex.set(this.events().length > 0 ? 0 : -1);
  }

  setSpeed(ms: number): void {
    const clamped = Math.max(80, Math.min(1500, Math.floor(ms)));
    this.speedMs.set(clamped);
    if (this.isPlaying()) {
      this.pause();
      this.play();
    }
  }

  destroy(): void {
    this.pause();
  }
}
