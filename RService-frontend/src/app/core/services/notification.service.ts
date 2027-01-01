import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiClientService);

  readonly pushRegistered = signal(false);

  async initPushIfNative(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;

    try {
      const perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') return;

      await PushNotifications.register();
      PushNotifications.addListener('registration', async (token) => {
        this.pushRegistered.set(true);
        const user = this.auth.currentUser();
        if (user && this.api.isConfigured()) {
          await this.api.request('device-tokens', {
            method: 'POST',
            body: {
              token: token.value,
              platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
            },
          });
        }
      });
    } catch {
      // Ignore push registration failures in web/simulator environments
    }
  }
}
