import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { AdminComponent } from './admin.component';

describe('AdminComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('admin@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('renders KPI cards and switches across all Coordinator modules', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    // Overview default view + analytics graphs
    expect(el.querySelector('[data-testid="admin-kpi-grid"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="admin-overview-panel"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="admin-overview-charts"]')).toBeTruthy();
    expect(el.textContent).toContain('Account Composition');
    expect(el.textContent).toContain('Boarding Operations');
    expect(el.textContent).toContain('Juan Dela Cruz');

    // Users & Roster
    fixture.componentInstance.selectTab('users');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="admin-users-panel"]')).toBeTruthy();
    expect(el.textContent).toContain('John Andrei King');

    // Fleet & Capacity
    fixture.componentInstance.selectTab('fleet');
    fixture.detectChanges();
    expect(el.textContent).toContain('Driver Capacity & Live Fleet');
    expect(el.textContent).toContain('2023-LPt6u-d');

    // Ride Operations
    fixture.componentInstance.selectTab('rides');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="admin-rides-panel"]')).toBeTruthy();
    expect(el.textContent).toContain('Picked up at Rizal Hwy');

    // Parent Links
    fixture.componentInstance.selectTab('links');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="admin-links-panel"]')).toBeTruthy();
    expect(el.textContent).toContain('Elena King');

    // Service Feedback
    fixture.componentInstance.selectTab('feedback');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="admin-feedback-panel"]')).toBeTruthy();
    expect(el.textContent).toContain('The drive is fine and smooth');

    // Audit & Consents
    fixture.componentInstance.selectTab('audit');
    fixture.detectChanges();
    expect(el.textContent).toContain('Security & Action Audit Trail');
    expect(el.textContent).toContain('system.seeded');

    const consentsBtn = el.querySelector('[data-testid="audit-subview-consents"]') as HTMLButtonElement;
    consentsBtn.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="admin-consents-table"]')).toBeTruthy();
    expect(el.textContent).toContain('Minor Guardian Consent');
  });

  it('supports user creation, profile editing, and safe account deletion via modals', async () => {
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    // Create user via handleCreateUser
    await cmp.handleCreateUser({
      email: 'carlos.reyes@rshs3.edu.ph',
      fullName: 'Carlos Reyes',
      password: 'Password123!',
      role: 'driver',
      gradeSection: '',
      maxStudents: 9,
    });
    fixture.detectChanges();

    const created = cmp.admin.users().find((u) => u.email === 'carlos.reyes@rshs3.edu.ph');
    expect(created).toBeTruthy();
    expect(created?.maxStudents).toBe(9);

    // Edit driver vehicle details
    await cmp.handleUpdateUser({
      userId: created!.id,
      fullName: 'Carlos M. Reyes',
      phone: '+63 917 888 9900',
      plateNumber: 'XYZ 901',
      bodyNumber: 'RS-12',
    });
    fixture.detectChanges();

    const edited = cmp.admin.users().find((u) => u.id === created!.id);
    expect(edited?.fullName).toBe('Carlos M. Reyes');
    expect(edited?.plateNumber).toBe('XYZ 901');
    expect(edited?.bodyNumber).toBe('RS-12');

    // Delete created user
    await cmp.handleDeleteUser(created!.id);
    fixture.detectChanges();
    expect(cmp.admin.users().some((u) => u.id === created!.id)).toBe(false);
  });

  it('redirects global quick search to Users & Roster', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;

    expect(cmp.activeTab()).toBe('overview');
    cmp.onGlobalSearchChange('Marianne');
    fixture.detectChanges();

    expect(cmp.activeTab()).toBe('users');
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Marianne Sylvia');
    expect(el.textContent).not.toContain('John Andrei King');
  });
});
