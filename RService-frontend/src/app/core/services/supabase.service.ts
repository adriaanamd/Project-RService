import { Injectable, computed } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  readonly isConfigured = computed(() => {
    const isTestRunner =
      typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom');
    if (isTestRunner) return false;
    return Boolean(environment.supabaseUrl?.trim() && environment.supabaseAnonKey?.trim());
  });

  readonly client: SupabaseClient | null = this.isConfigured()
    ? createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      })
    : null;
}
