import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../../core/services/demo-store.service';
import { OnboardingSheetComponent } from './onboarding-sheet.component';

describe('OnboardingSheetComponent (S8)', () => {
  let store: DemoStoreService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [OnboardingSheetComponent],
    }).compileComponents();
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('juan.delacruz@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('displays assigned students with Pick Up and Drop pills and absence badge', () => {
    const fixture = TestBed.createComponent(OnboardingSheetComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('students', [
      {
        userId: 'u-student-1',
        fullName: 'John Andrei King',
        gradeSection: 'Grade 12 - STEM A',
        userCode: 'LPt6uzEFCAW',
        isSharingLocation: true,
        isAbsentToday: true,
      },
    ]);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('On Boarding');
    expect(el.textContent).toContain('John Andrei King');
    expect(el.textContent).toContain('Not Riding Today');
    expect(el.querySelector('[data-testid="pickup-btn-u-student-1"]')).toBeTruthy();
    expect(el.querySelector('[data-testid="drop-btn-u-student-1"]')).toBeTruthy();
  });
});
