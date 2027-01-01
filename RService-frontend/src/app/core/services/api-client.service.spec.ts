import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientService } from './api-client.service';

describe('ApiClientService', () => {
  let api: ApiClientService;

  beforeEach(() => {
    localStorage.clear();
    (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL =
      'https://test-ref.supabase.co/functions/v1/';
    TestBed.configureTestingModule({});
    api = TestBed.inject(ApiClientService);
  });

  afterEach(() => {
    delete (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL;
    vi.restoreAllMocks();
  });

  it('normalizes VITE_API_BASE_URL and sends Bearer token on authenticated requests', async () => {
    expect(api.baseUrl()).toBe('https://test-ref.supabase.co/functions/v1');

    api.setSession({
      accessToken: 'tok-123',
      refreshToken: 'ref-456',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await api.request<{ ok: boolean }>('services/lookup', {
      query: { code: '2023-LPt6u-d' },
    });

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://test-ref.supabase.co/functions/v1/services/lookup?code=2023-LPt6u-d',
      expect.objectContaining({
        method: 'GET',
        headers: expect.objectContaining({ Authorization: 'Bearer tok-123' }),
      }),
    );
  });

  it('refreshes expired token on 401 and retries once', async () => {
    api.setSession({
      accessToken: 'old-tok',
      refreshToken: 'ref-tok',
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
    });

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Expired' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            session: {
              accessToken: 'new-tok',
              refreshToken: 'new-ref',
              expiresAt: Math.floor(Date.now() / 1000) + 3600,
            },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ events: [] }), { status: 200 }),
      );

    const res = await api.request<{ events: unknown[] }>('rides');
    expect(res.events).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(api.session()?.accessToken).toBe('new-tok');
  });
});
