import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { RideService } from './ride.service';

describe('RideService', () => {
  let rides: RideService;
  let auth: AuthService;
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    auth = TestBed.inject(AuthService);
    rides = TestBed.inject(RideService);
  });

  it('records Pick Up and Drop events into History Logs', async () => {
    await auth.signIn('juan.delacruz@rservice.rshs3.edu.ph', 'RService2026!');
    const initialCount = rides.historyLogs().length;

    await rides.markEvent('u-student-2', 'drop', 'Dropped at RSHS III');
    expect(rides.historyLogs().length).toBe(initialCount + 1);
    expect(rides.historyLogs()[0].type).toBe('drop');
  });
});
