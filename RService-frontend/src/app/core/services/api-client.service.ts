import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface ApiSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  query?: Record<string, string | undefined>;
  allowRefresh?: boolean;
}

const SESSION_KEY = 'rservice_api_session_v1';

@Injectable({ providedIn: 'root' })
export class ApiClientService {
  private readonly sessionState = signal<ApiSession | null>(this.loadStoredSession());
  private refreshInFlight: Promise<string | null> | null = null;

  readonly baseUrl = computed(() => {
    const override = (globalThis as { VITE_API_BASE_URL?: string }).VITE_API_BASE_URL;
    return (override ?? environment.apiBaseUrl ?? '').trim().replace(/\/+$/, '');
  });

  readonly isConfigured = computed(() => {
    const isTestRunner =
      typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom');
    if (isTestRunner) return false;
    return Boolean(this.baseUrl());
  });

  readonly session = this.sessionState.asReadonly();

  setSession(session: ApiSession | null): void {
    this.sessionState.set(session);
    try {
      if (session) {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }

  clearSession(): void {
    this.setSession(null);
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const base = this.baseUrl();
    if (!base) {
      throw new Error('VITE_API_BASE_URL is not configured');
    }

    const cleanPath = path.replace(/^\/+/, '');
    const url = new URL(`${base}/${cleanPath}`);
    if (options.query) {
      for (const [key, val] of Object.entries(options.query)) {
        if (val !== undefined && val !== '') {
          url.searchParams.set(key, val);
        }
      }
    }

    const requiresAuth = options.auth !== false;
    let token: string | null = null;
    if (requiresAuth) {
      token = await this.ensureValidAccessToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
    }

    const headers: Record<string, string> = {};
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(url.toString(), {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (
      res.status === 401 &&
      requiresAuth &&
      options.allowRefresh !== false &&
      this.sessionState()?.refreshToken
    ) {
      const refreshed = await this.refreshAccessToken();
      if (refreshed) {
        return this.request<T>(path, { ...options, allowRefresh: false });
      }
    }

    const rawText = await res.text();
    let parsed: unknown = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { error: rawText };
      }
    }

    if (!res.ok) {
      const errObj = parsed as { error?: string; message?: string } | null;
      throw new Error(errObj?.error || errObj?.message || `Request failed (${res.status})`);
    }

    return parsed as T;
  }

  private async ensureValidAccessToken(): Promise<string | null> {
    const current = this.sessionState() ?? this.loadStoredSession();
    if (!current?.accessToken) {
      this.sessionState.set(null);
      return null;
    }
    if (this.sessionState() !== current) {
      this.sessionState.set(current);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (current.expiresAt - nowSec > 60) {
      return current.accessToken;
    }

    if (!current.refreshToken) {
      this.clearSession();
      return null;
    }

    return this.refreshAccessToken();
  }

  private async refreshAccessToken(): Promise<string | null> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const current = this.sessionState();
    if (!current?.refreshToken || !this.baseUrl()) {
      this.clearSession();
      return null;
    }

    this.refreshInFlight = (async () => {
      try {
        const res = await fetch(`${this.baseUrl()}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: current.refreshToken }),
        });
        if (!res.ok) {
          this.clearSession();
          return null;
        }
        const data = (await res.json()) as { session?: ApiSession };
        if (!data.session?.accessToken) {
          this.clearSession();
          return null;
        }
        this.setSession(data.session);
        return data.session.accessToken;
      } catch {
        return null;
      } finally {
        this.refreshInFlight = null;
      }
    })();

    return this.refreshInFlight;
  }

  private loadStoredSession(): ApiSession | null {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<ApiSession>;
      if (!parsed.accessToken || !parsed.refreshToken) return null;
      return {
        accessToken: parsed.accessToken,
        refreshToken: parsed.refreshToken,
        expiresAt: parsed.expiresAt ?? 0,
      };
    } catch {
      return null;
    }
  }
}
