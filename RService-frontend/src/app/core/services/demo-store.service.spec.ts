import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from './demo-store.service';

describe('DemoStoreService (RLS & Business Rules Parity)', () => {
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
  });

  it('enforces Section 4 location visibility by role', () => {
    const studentVisible = store.getVisibleLocations('u-student-1');
    expect(studentVisible.map((l) => l.userId)).toEqual(['u-driver-1']);

    const driverVisible = store.getVisibleLocations('u-driver-1');
    expect(driverVisible.map((l) => l.userId).sort()).toEqual([
      'u-driver-1',
      'u-student-1',
      'u-student-2',
    ]);

    const parentVisible = store.getVisibleLocations('u-parent-1');
    expect(parentVisible.map((l) => l.userId)).toEqual(['u-student-1']);
  });

  it('enforces driver capacity limit when joining a service', () => {
    store.adminSetCapacity('u-driver-1', 2);
    expect(() =>
      store.signUp({
        role: 'student',
        email: 'extra@rshs3.edu.ph',
        fullName: 'Extra Student',
        password: 'Password123!',
        gradeSection: 'Grade 10 - A',
        serviceCode: '2023-LPt6u-d',
        isMinor: true,
        guardianName: 'Guardian',
      }),
    ).toThrow(/maximum capacity/i);
  });

  it('requires student approval before parent sees linked child', () => {
    const parent = store.signUp({
      role: 'parent',
      email: 'newparent@rshs3.edu.ph',
      fullName: 'New Parent',
      password: 'Password123!',
      studentUserCode: 'MNS842KLQ9P',
      isMinor: false,
    });

    expect(store.getVisibleLocations(parent.id)).toEqual([]);
    const pending = store.getParentLinksForStudent('u-student-2').find((l) => l.parentId === parent.id);
    expect(pending?.status).toBe('pending');

    store.respondParentLink(pending!.linkId, 'approved');
    expect(store.getVisibleLocations(parent.id).map((l) => l.userId)).toEqual(['u-student-2']);
  });

  it('flags student absent and clears flag on pickup', () => {
    store.markRideEvent('u-student-1', 'u-student-1', 'absent', 'Not riding');
    expect(store.getStudentDetails('u-student-1')?.isAbsentToday).toBe(true);

    store.markRideEvent('u-driver-1', 'u-student-1', 'pickup');
    expect(store.getStudentDetails('u-student-1')?.isAbsentToday).toBe(false);
  });
});
