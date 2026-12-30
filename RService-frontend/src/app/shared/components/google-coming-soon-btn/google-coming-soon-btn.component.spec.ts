import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ToastService } from '../../../core/services/toast.service';
import { GoogleComingSoonBtnComponent } from './google-coming-soon-btn.component';

describe('GoogleComingSoonBtnComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoogleComingSoonBtnComponent],
    }).compileComponents();
  });

  it('shows coming soon toast when clicked', () => {
    const fixture = TestBed.createComponent(GoogleComingSoonBtnComponent);
    const toast = TestBed.inject(ToastService);
    fixture.detectChanges();

    const btn = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    btn.click();

    expect(toast.toasts().some((t) => /coming soon/i.test(t.text))).toBe(true);
  });
});
