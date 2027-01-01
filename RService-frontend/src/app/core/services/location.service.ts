import { Injectable, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import { environment } from '../../../environments/environment';
import { LiveLocation } from '../models/location.model';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { RealtimeSyncService } from './realtime-sync.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class LocationService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly api = inject(ApiClientService);
  private readonly realtime = inject(RealtimeSyncService);
  private readonly toast = inject(ToastService);

  private timerId: ReturnType<typeof setInterval> | null = null;
  readonly nowTick = signal(Date.now());
  private clockId: ReturnType<typeof setInterval> | null = null;

  readonly isSharing = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return false;
    if (user.role === 'driver') return this.auth.driverDetails()?.isSharingLocation ?? false;
    if (user.role === 'student') return this.auth.studentDetails()?.isSharingLocation ?? false;
    return false;
  });

  readonly visibleLocations = computed<LiveLocation[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    if (!this.api.isConfigured()) {
      return this.demo.getVisibleLocations(user.id);
    }
    return this.remoteLocations();
  });

  private readonly remoteLocations = signal<LiveLocation[]>([]);

  constructor() {
    if (
      typeof window !== 'undefined' &&
      typeof navigator !== 'undefined' &&
      !navigator.userAgent?.includes('jsdom')
    ) {
      this.clockId = setInterval(() => this.nowTick.set(Date.now()), 5000);
    }

    effect(() => {
      const user = this.auth.currentUser();
      if (user && this.api.isConfigured()) {
        void this.refreshRemoteLocations();
        this.realtime.subscribe(() => {
          void this.refreshRemoteLocations();
        });
      } else if (!user && this.api.isConfigured()) {
        void this.realtime.unsubscribe();
        this.remoteLocations.set([]);
      }

      const sharing = this.isSharing();
      if (sharing && user && (user.role === 'driver' || user.role === 'student')) {
        this.startBroadcasting();
      } else {
        this.stopBroadcasting();
      }
    });
  }

  ngOnDestroy(): void {
    this.stopBroadcasting();
    if (this.clockId) {
      clearInterval(this.clockId);
      this.clockId = null;
    }
  }

  async refreshRemoteLocations(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<{ locations: LiveLocation[] }>('locations');
      this.remoteLocations.set(res.locations ?? []);
    } catch {
      // Ignore transient refresh errors
    }
  }

  async toggleSharing(enabled: boolean): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    if (!this.api.isConfigured()) {
      this.demo.toggleLocationSharing(user.id, enabled);
      if (enabled) {
        await this.captureAndPublishOnce();
      }
      this.toast.show(
        enabled ? 'Live location sharing enabled' : 'Live location sharing turned off',
        'info',
      );
      return;
    }

    try {
      const res = await this.api.request<{
        isSharingLocation: boolean;
        locations: LiveLocation[];
      }>('locations/toggle', {
        method: 'POST',
        body: { enabled },
      });
      this.remoteLocations.set(res.locations ?? []);
      await this.auth.refreshCurrentProfile();
      if (enabled) {
        await this.captureAndPublishOnce();
      }
      this.toast.show(
        enabled ? 'Live location sharing enabled' : 'Live location sharing turned off',
        'info',
      );
    } catch {
      this.toast.show('Could not update location sharing state', 'error');
    }
  }

  async simulateStepForDemo(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user || this.api.isConfigured()) return;
    const current = this.demo.getVisibleLocations(user.id).find((l) => l.userId === user.id);
    const baseLat = current?.lat ?? environment.rshs3Center.lat;
    const baseLng = current?.lng ?? environment.rshs3Center.lng;
    const jitterLat = (Math.random() - 0.5) * 0.0012;
    const jitterLng = (Math.random() - 0.5) * 0.0012;
    this.demo.upsertLocation(user.id, baseLat + jitterLat, baseLng + jitterLng, 7.5);
  }

  async captureAndPublishOnce(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;

    let lat = environment.rshs3Center.lat + (Math.random() - 0.5) * 0.002;
    let lng = environment.rshs3Center.lng + (Math.random() - 0.5) * 0.002;
    let accuracy = 10;

    try {
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 1500,
      });
      lat = pos.coords.latitude;
      lng = pos.coords.longitude;
      accuracy = pos.coords.accuracy ?? 10;
    } catch {
      // Browser/desktop fallback to RSHS III coordinates when GPS permission is unavailable
    }

    if (!this.api.isConfigured()) {
      this.demo.upsertLocation(user.id, lat, lng, accuracy);
      return;
    }

    try {
      const res = await this.api.request<{ locations: LiveLocation[] }>('locations', {
        method: 'PUT',
        body: { lat, lng, accuracy },
      });
      this.remoteLocations.set(res.locations ?? []);
    } catch {
      // Ignore transient location publish failures
    }
  }

  private startBroadcasting(): void {
    if (this.timerId) return;
    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) return;
    void this.captureAndPublishOnce();
    this.timerId = setInterval(() => {
      void this.captureAndPublishOnce();
    }, environment.locationIntervalMs);
  }

  private stopBroadcasting(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
