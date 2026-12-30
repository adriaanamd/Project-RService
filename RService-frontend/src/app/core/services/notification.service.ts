import { Injectable, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly auth = inject(AuthService);
  private readonly supabase = inject(SupabaseService);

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
        if (user && this.supabase.isConfigured() && this.supabase.client) {
          await this.supabase.client.from('device_tokens').upsert({
            user_id: user.id,
            token: token.value,
            platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
          });
        }
      });
    } catch {
      // Ignore push registration failures in web/simulator environments
    }
  }
}
