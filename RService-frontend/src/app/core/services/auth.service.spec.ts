import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';

describe('AuthService', () => {
  let auth: AuthService;
  let store: DemoStoreService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('signs in, leaves service keeping history, and signs out', async () => {
    const user = await auth.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
    expect(user.role).toBe('student');
    expect(auth.assignedDriver()?.fullName).toBe('Juan Dela Cruz');

    await auth.leaveService();
    expect(auth.assignedDriver()).toBeNull();
    expect(store.getRideEventsForUser(user.id).length).toBeGreaterThan(0);

    await auth.joinService('2023-LPt6u-d');
    expect(auth.assignedDriver()?.driverId).toBe('u-driver-1');

    await auth.signOut();
    expect(auth.isAuthenticated()).toBe(false);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/signin');
  });
});
