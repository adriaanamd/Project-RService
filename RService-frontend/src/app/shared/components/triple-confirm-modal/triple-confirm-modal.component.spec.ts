import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TripleConfirmModalComponent } from './triple-confirm-modal.component';

describe('TripleConfirmModalComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TripleConfirmModalComponent],
    }).compileComponents();
  });

  it('enforces 3 sequential verification steps before emitting confirmed', () => {
    const fixture = TestBed.createComponent(TripleConfirmModalComponent);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('title', 'Delete Sensitive Data');
    fixture.componentRef.setInput('summary', 'Permanent action warning');
    fixture.componentRef.setInput('impacts', ['Impact 1', 'Impact 2']);
    fixture.componentRef.setInput('expectedPhrase', 'DELETE NOW');

    let emitted = 0;
    fixture.componentInstance.confirmed.subscribe(() => {
      emitted++;
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    // Step 1: Warning & impact review
    expect(el.querySelector('[data-testid="triple-step-1"]')).toBeTruthy();
    expect(el.textContent).toContain('Impact 1');
    (el.querySelector('[data-testid="triple-step1-next"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    // Step 2: Explicit checkbox required
    expect(el.querySelector('[data-testid="triple-step-2"]')).toBeTruthy();
    const step2Next = el.querySelector('[data-testid="triple-step2-next"]') as HTMLButtonElement;
    expect(step2Next.disabled).toBe(true);

    fixture.componentInstance.acknowledged.set(true);
    fixture.detectChanges();
    expect(step2Next.disabled).toBe(false);
    step2Next.click();
    fixture.detectChanges();

    // Step 3: Exact typed phrase required
    expect(el.querySelector('[data-testid="triple-step-3"]')).toBeTruthy();
    const submitBtn = el.querySelector('[data-testid="triple-confirm-submit"]') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fixture.componentInstance.typedPhrase.set('WRONG');
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(true);

    fixture.componentInstance.typedPhrase.set('DELETE NOW');
    fixture.detectChanges();
    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();

    expect(emitted).toBe(1);
  });
});
