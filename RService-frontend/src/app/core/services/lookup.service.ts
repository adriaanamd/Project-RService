import { Injectable, inject } from '@angular/core';
import { DemoStoreService } from './demo-store.service';
import { SupabaseService } from './supabase.service';

export interface ServiceLookupResult {
  found: boolean;
  driverName?: string;
  slotsAvailable?: number;
}

@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly supabase = inject(SupabaseService);
  private readonly demo = inject(DemoStoreService);

  async lookupServiceCode(code: string): Promise<ServiceLookupResult> {
    const clean = code.trim();
    if (!clean) return { found: false };

    if (!this.supabase.isConfigured() || !this.supabase.client) {
      const db = this.demo.state();
      const drv = db.drivers.find((d) => d.serviceCode.toLowerCase() === clean.toLowerCase());
      if (!drv) return { found: false };
      const prof = db.users.find((u) => u.id === drv.userId);
      const count = db.students.filter((s) => s.driverId === drv.userId).length;
      return {
        found: true,
        driverName: prof?.fullName ?? 'Driver',
        slotsAvailable: Math.max(drv.maxStudents - count, 0),
      };
    }

    const { data, error } = await this.supabase.client.rpc('lookup_service_code', {
      p_code: clean,
    });
    if (error || !data) return { found: false };
    return {
      found: Boolean(data.found),
      driverName: data.driver_name,
      slotsAvailable: data.slots_available,
    };
  }
}
