import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { TransactionsComponent } from './transactions.component';

describe('TransactionsComponent (S7)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [TransactionsComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('renders Driver Info card, History Logs, and LEAVE SERVICE button', () => {
    const fixture = TestBed.createComponent(TransactionsComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Transactions');
    expect(el.textContent).toContain('Juan Dela Cruz');
    expect(el.textContent).toContain('History Logs');
    expect(el.querySelector('[data-testid="leave-service-btn"]')).toBeTruthy();
  });
});
