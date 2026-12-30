import { Injectable, inject, signal } from '@angular/core';
import { RealtimeChannel } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

@Injectable({ providedIn: 'root' })
export class RealtimeSyncService {
  private readonly supabase = inject(SupabaseService);
  private channel: RealtimeChannel | null = null;

  readonly connected = signal(false);
  readonly lastPulseAt = signal<string | null>(null);

  subscribe(onChange: () => void): void {
    const client = this.supabase.client;
    if (!this.supabase.isConfigured() || !client || this.channel) return;

    this.channel = client
      .channel('rservice-live-updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'locations' }, () => {
        this.lastPulseAt.set(new Date().toISOString());
        onChange();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        this.lastPulseAt.set(new Date().toISOString());
        onChange();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ride_events' }, () => {
        this.lastPulseAt.set(new Date().toISOString());
        onChange();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parent_links' }, () => {
        this.lastPulseAt.set(new Date().toISOString());
        onChange();
      })
      .subscribe((status) => {
        this.connected.set(status === 'SUBSCRIBED');
      });
  }

  async unsubscribe(): Promise<void> {
    if (!this.channel || !this.supabase.client) return;
    await this.supabase.client.removeChannel(this.channel);
    this.channel = null;
    this.connected.set(false);
  }
}
