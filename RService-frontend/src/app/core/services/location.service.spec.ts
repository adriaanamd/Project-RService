import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { LocationService } from './location.service';

describe('LocationService', () => {
  let locationService: LocationService;
  let auth: AuthService;
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    auth = TestBed.inject(AuthService);
    locationService = TestBed.inject(LocationService);
  });

  it('toggles sharing state and removes live location when turned off', async () => {
    await auth.signIn('juan.delacruz@rservice.rshs3.edu.ph', 'RService2026!');
    expect(locationService.isSharing()).toBe(true);

    await locationService.toggleSharing(false);
    expect(locationService.isSharing()).toBe(false);
    expect(locationService.visibleLocations().some((l) => l.userId === 'u-driver-1')).toBe(false);
  });
});
