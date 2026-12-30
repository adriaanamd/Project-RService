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

  it('renders KPI cards and switches between Users, Fleet, and Audit tabs', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="admin-kpi-grid"]')).toBeTruthy();
    expect(el.textContent).toContain('Juan Dela Cruz');

    fixture.componentInstance.activeTab.set('fleet');
    fixture.detectChanges();
    expect(el.textContent).toContain('Driver Capacity & Live Fleet');

    fixture.componentInstance.activeTab.set('audit');
    fixture.detectChanges();
    expect(el.textContent).toContain('system.seeded');
  });
});
