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

  it('requires confirmation before signing out and triple-confirm before deleting account', () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(DemoStoreService);

    // Clicking logout opens confirmation modal without signing out immediately
    (el.querySelector('[data-testid="logout-btn"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Sign Out of RService?');
    expect(store.getCurrentUser()).not.toBeNull();

    // Opening Delete Account triggers the 3-step modal
    (el.querySelector('[data-testid="delete-account-btn"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="triple-confirm-modal"]')).toBeTruthy();
    expect(el.textContent).toContain('Step 1 of 3');
  });
});
