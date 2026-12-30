import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { FeedbackComponent } from './feedback.component';

describe('FeedbackComponent (S9)', () => {
  let store: DemoStoreService;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [FeedbackComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('displays driver name and appends submitted feedback', async () => {
    const fixture = TestBed.createComponent(FeedbackComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Juan Dela Cruz (Driver)');

    fixture.componentInstance.comment.set('Always arrives early at the Kalayaan gate.');
    await fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(el.textContent).toContain('Always arrives early at the Kalayaan gate.');
  });
});
