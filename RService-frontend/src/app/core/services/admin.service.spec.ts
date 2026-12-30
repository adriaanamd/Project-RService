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
});
