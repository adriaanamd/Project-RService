import { Injectable, computed, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { ChatService } from './chat.service';

const READ_KEY = 'rservice_last_read_v1';

@Injectable({ providedIn: 'root' })
export class UnreadTrackerService {
  private readonly auth = inject(AuthService);
  private readonly chat = inject(ChatService);
  private readonly readMap = signal<Record<string, string>>(this.load());

  readonly totalUnread = computed(() => {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return 0;
    const map = this.readMap();
    let count = 0;
    for (const conv of this.chat.conversations()) {
      const msgs = this.chat.getMessages(conv.id);
      const lastReadMs = map[conv.id] ? Date.parse(map[conv.id]) : 0;
      for (const m of msgs) {
        if (m.senderId !== userId && Date.parse(m.createdAt) > lastReadMs) {
          count += 1;
        }
      }
    }
    return count;
  });

  unreadForConversation(conversationId: string): number {
    const userId = this.auth.currentUser()?.id;
    if (!userId) return 0;
    const lastReadMs = this.readMap()[conversationId]
      ? Date.parse(this.readMap()[conversationId])
      : 0;
    return this.chat
      .getMessages(conversationId)
      .filter((m) => m.senderId !== userId && Date.parse(m.createdAt) > lastReadMs).length;
  }

  markRead(conversationId: string): void {
    const next = { ...this.readMap(), [conversationId]: new Date().toISOString() };
    this.readMap.set(next);
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage failures
    }
  }

  private load(): Record<string, string> {
    try {
      const raw = localStorage.getItem(READ_KEY);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  }
}
