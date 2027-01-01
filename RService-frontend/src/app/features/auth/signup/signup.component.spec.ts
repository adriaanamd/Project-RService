import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { SignupComponent } from './signup.component';

describe('SignupComponent (S2)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SignupComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders Google Coming Soon instead of Facebook and switches fields per role', () => {
    const fixture = TestBed.createComponent(SignupComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Continue with Google');
    expect(el.textContent).toContain('Coming Soon');
    expect(el.textContent).not.toContain('Facebook');
    expect(el.querySelector('[data-testid="signup-grade-section"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="signup-service-code"]')).toBeTruthy();

    fixture.componentInstance.role.set('parent');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="signup-student-id"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="signup-service-code"]')).toBeFalsy();

    fixture.componentInstance.role.set('driver');
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="signup-student-id"]')).toBeFalsy();
    expect(el.querySelector('[data-testid="signup-grade-section"]')).toBeFalsy();
  });

  it('does not expose admin in the role dropdown', () => {
    const fixture = TestBed.createComponent(SignupComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    (el.querySelector('[data-testid="role-select"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const options = Array.from(el.querySelectorAll('[data-testid^="role-option-"]')).map((o) =>
      o.getAttribute('data-testid')?.replace('role-option-', ''),
    );
    expect(options).toEqual(['student', 'driver', 'parent']);
  });

  it('requires accepting Terms & Conditions and opens Terms modal', async () => {
    const fixture = TestBed.createComponent(SignupComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.email.set('new.user@rshs3.edu.ph');
    fixture.componentInstance.fullName.set('Test Student');
    fixture.componentInstance.password.set('Password123!');
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="signup-error"]')?.textContent).toContain(
      'Terms & Conditions',
    );

    (el.querySelector('[data-testid="open-terms-link"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="legal-modal"]')?.textContent).toContain(
      'Terms & Conditions of Use',
    );
  });
});
