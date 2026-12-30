import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from './auth.service';
import { ChatService } from './chat.service';
import { DemoStoreService } from './demo-store.service';

describe('ChatService', () => {
  let chat: ChatService;
  let auth: AuthService;
  let store: DemoStoreService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    store = TestBed.inject(DemoStoreService);
    store.resetDemoData();
    auth = TestBed.inject(AuthService);
    chat = TestBed.inject(ChatService);
  });

  it('returns service group and direct conversations and sends messages', async () => {
    await auth.signIn('john.king@rservice.rshs3.edu.ph', 'RService2026!');
    expect(chat.serviceGroupChat()?.title).toBe('Service');
    expect(chat.directChats().length).toBeGreaterThan(0);

    await chat.sendMessage('conv-group-1', 'On my way to the stop!');
    const msgs = chat.getMessages('conv-group-1');
    expect(msgs.some((m) => m.body === 'On my way to the stop!')).toBe(true);
  });
});
