import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { DemoStoreService } from './demo-store.service';
import { UnreadTrackerService } from './unread-tracker.service';

describe('UnreadTrackerService', () => {
  let store: DemoStoreService;
  let unread: UnreadTrackerService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    store.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
    unread = TestBed.inject(UnreadTrackerService);
  });

  it('counts unread peer messages and clears count when marked read', () => {
    expect(unread.totalUnread()).toBeGreaterThan(0);
    unread.markRead('conv-group-1');
    expect(unread.unreadForConversation('conv-group-1')).toBe(0);
  });
});
