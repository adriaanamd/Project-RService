import { Injectable, inject } from '@angular/core';
import { ApiClientService } from './api-client.service';
import { DemoStoreService } from './demo-store.service';

export interface ServiceLookupResult {
  found: boolean;
  driverName?: string;
  slotsAvailable?: number;
}

@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly api = inject(ApiClientService);
  private readonly demo = inject(DemoStoreService);

  async lookupServiceCode(code: string): Promise<ServiceLookupResult> {
    const clean = code.trim();
    if (!clean) return { found: false };

    if (!this.api.isConfigured()) {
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

    try {
      return await this.api.request<ServiceLookupResult>('services/lookup', {
        method: 'GET',
        query: { code: clean },
      });
    } catch {
      return { found: false };
    }
  }
}
