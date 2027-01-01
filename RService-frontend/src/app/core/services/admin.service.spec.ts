import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AdminService } from './admin.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';

describe('AdminService', () => {
  let admin: AdminService;
  let auth: AuthService;
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    auth = TestBed.inject(AuthService);
    admin = TestBed.inject(AdminService);
  });

  it('exposes fleet stats, updates capacity, and enforces capacity on assignment', async () => {
    await auth.signIn('admin@rservice.rshs3.edu.ph', 'RService2026!');
    expect(admin.stats().drivers).toBe(1);

    await admin.setDriverCapacity('u-driver-1', 2);
    await admin.createUser({
      email: 'newstu@rshs3.edu.ph',
      fullName: 'New Student',
      password: 'Password123!',
      role: 'student',
      gradeSection: 'Grade 9 - A',
    });

    const newStu = admin.users().find((u) => u.email === 'newstu@rshs3.edu.ph')!;
    await expect(admin.assignStudent(newStu.id, 'u-driver-1')).rejects.toThrow(/max capacity/i);
  });

  it('updates user metadata, deletes non-admin users, and moderates parent links', async () => {
    await auth.signIn('admin@rservice.rshs3.edu.ph', 'RService2026!');

    await admin.updateUser({
      userId: 'u-driver-1',
      fullName: 'Juan M. Dela Cruz',
      plateNumber: 'ABC 1234',
      bodyNumber: 'RS-09',
    });
    const updatedDriver = admin.users().find((u) => u.id === 'u-driver-1');
    expect(updatedDriver?.fullName).toBe('Juan M. Dela Cruz');
    expect(updatedDriver?.plateNumber).toBe('ABC 1234');
    expect(updatedDriver?.bodyNumber).toBe('RS-09');

    await admin.respondParentLink('pl-1', 'rejected');
    expect(admin.parentLinks().find((l) => l.id === 'pl-1')?.status).toBe('rejected');

    await expect(admin.deleteUser('u-admin-1')).rejects.toThrow(/active admin/i);

    await admin.createUser({
      email: 'temp.parent@rshs3.edu.ph',
      fullName: 'Temp Parent',
      password: 'Password123!',
      role: 'parent',
    });
    const created = admin.users().find((u) => u.email === 'temp.parent@rshs3.edu.ph')!;
    await admin.deleteUser(created.id);
    expect(admin.users().some((u) => u.id === created.id)).toBe(false);

    expect(admin.rideEvents().length).toBeGreaterThan(0);
    expect(admin.feedbackList().length).toBeGreaterThan(0);
    expect(admin.consents().length).toBeGreaterThan(0);
  });
});
