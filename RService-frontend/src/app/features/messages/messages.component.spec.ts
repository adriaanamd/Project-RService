import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from '../../core/services/demo-store.service';
import { MessagesComponent } from './messages.component';

describe('MessagesComponent (S5)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [MessagesComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    const store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
  });

  it('displays Service Chat and Driver direct chat row', () => {
    const fixture = TestBed.createComponent(MessagesComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Service Chat');
    expect(el.textContent).toContain('Driver: Juan Dela Cruz');
    expect(el.querySelector('[data-testid="messages-compose-fab"]')).toBeTruthy();
  });
});
