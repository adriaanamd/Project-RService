import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, UrlTree } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../services/demo-store.service';
import { guestGuard } from './guest.guard';

describe('guestGuard', () => {
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
  });

  it('redirects signed-in admin to /admin and mobile roles to /app/map', () => {
    const router = TestBed.inject(Router);

    store.signIn('admin@rservice.rshs3.edu.ph', 'RService2026!');
    const adminTree = TestBed.runInInjectionContext(() => guestGuard({} as never, {} as never));
    expect(router.serializeUrl(adminTree as UrlTree)).toBe('/admin');

    store.signOut();
    store.signIn('juan.delacruz@rservice.rshs3.edu.ph', 'RService2026!');
    const driverTree = TestBed.runInInjectionContext(() => guestGuard({} as never, {} as never));
    expect(router.serializeUrl(driverTree as UrlTree)).toBe('/app/map');
  });
});
