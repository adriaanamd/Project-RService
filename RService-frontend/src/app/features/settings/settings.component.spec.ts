import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent (S10)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('juan.delacruz@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('displays Driver name, yellow role label, codes, and LOGOUT', () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="settings-fullname"]')?.textContent).toContain(
      'Juan Dela Cruz',
    );
    expect(el.querySelector('[data-testid="settings-role"]')?.textContent).toContain('Driver');
    expect(el.textContent).toContain('Service Code: 2023-LPt6u-d');
    expect(el.textContent).toContain('Enable Location');
    const toggle = el.querySelector('[data-testid="settings-location-toggle"]') as HTMLInputElement;
    expect(toggle).toBeTruthy();
    expect(toggle.checked).toBe(true);
    expect(el.querySelector('[data-testid="terms-privacy-row"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="logout-btn"]')).toBeTruthy();
  });
});
