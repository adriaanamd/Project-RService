import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientService } from './api-client.service';
import { RealtimeSyncService } from './realtime-sync.service';

describe('RealtimeSyncService', () => {
  let api: ApiClientService;
  let realtime: RealtimeSyncService;

  beforeEach(() => {
    localStorage.clear();
    (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL =
      'https://test-ref.supabase.co/functions/v1';
    TestBed.configureTestingModule({});
    api = TestBed.inject(ApiClientService);
    realtime = TestBed.inject(RealtimeSyncService);
  });

  afterEach(async () => {
    await realtime.unsubscribe();
    delete (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL;
    vi.restoreAllMocks();
  });

  it('tracks connected state and unsubscribes cleanly', async () => {
    expect(realtime.connected()).toBe(false);
    await realtime.unsubscribe();
    expect(realtime.connected()).toBe(false);
    expect(api.baseUrl()).toBe('https://test-ref.supabase.co/functions/v1');
  });
});
