import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../../core/services/demo-store.service';
import { SigninComponent } from './signin.component';

describe('SigninComponent (S3)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SigninComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    TestBed.inject(DemoStoreService).resetDemoData();
  });

  it('renders Google Coming Soon button and validates invalid credentials', async () => {
    const fixture = TestBed.createComponent(SigninComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Welcome Back,');
    expect(el.textContent).toContain('Continue with Google');
    expect(el.textContent).not.toContain('Facebook');

    fixture.componentInstance.email.set('john.king@rservice.rshs3.edu.ph');
    fixture.componentInstance.password.set('wrong-pw');
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="signin-error"]')?.textContent).toContain(
      'Invalid email or password',
    );
  });
});
