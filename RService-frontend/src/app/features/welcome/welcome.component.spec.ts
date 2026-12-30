import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WelcomeComponent } from './welcome.component';

describe('WelcomeComponent (S1)', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WelcomeComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('steps through 3 Capstone slides and navigates to /signup on Getting Started', () => {
    const fixture = TestBed.createComponent(WelcomeComponent);
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture.detectChanges();
    expect(fixture.componentInstance.activeSlide()).toBe(0);

    fixture.componentInstance.nextSlide();
    expect(fixture.componentInstance.activeSlide()).toBe(1);

    fixture.componentInstance.nextSlide();
    expect(fixture.componentInstance.activeSlide()).toBe(2);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('RSERVICE');
    expect(compiled.textContent).toContain('Our Service for your Service');

    fixture.componentInstance.getStarted();
    expect(navSpy).toHaveBeenCalledWith('/signup');
  });
});
