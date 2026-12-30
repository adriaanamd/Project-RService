import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../services/demo-store.service';
import { roleGuard } from './role.guard';

describe('roleGuard', () => {
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
  });

  it('blocks non-admin from /admin and redirects to /app/map', () => {
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
    const guard = roleGuard(['admin']);
    const result = TestBed.runInInjectionContext(() => guard({} as never, {} as never));
    const router = TestBed.inject(Router);
    expect(router.serializeUrl(result as UrlTree)).toBe('/app/map');
  });

  it('allows admin to access admin routes', () => {
    store.signIn('admin@rservice.rshs3.edu.ph', 'RService2026!');
    const guard = roleGuard(['admin']);
    const result = TestBed.runInInjectionContext(() => guard({} as never, {} as never));
    expect(result).toBe(true);
  });
});
