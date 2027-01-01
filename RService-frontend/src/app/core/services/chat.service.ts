import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ChatMessage, ConversationSummary } from '../models/chat.model';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { OfflineQueueService, QueuedChatMessage } from './offline-queue.service';
import { ToastService } from './toast.service';

interface ChatsResponse {
  conversations: ConversationSummary[];
  messages: Record<string, ChatMessage[]>;
}

interface DirectChatResponse extends ChatsResponse {
  conversationId: string;
}

interface SendMessageResponse extends ChatsResponse {
  sent: boolean;
  absentMarked: boolean;
}

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly api = inject(ApiClientService);
  private readonly offline = inject(OfflineQueueService);
  private readonly toast = inject(ToastService);

  private readonly remoteConversations = signal<ConversationSummary[]>([]);
  private readonly remoteMessages = signal<Record<string, ChatMessage[]>>({});

  readonly conversations = computed<ConversationSummary[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    if (!this.api.isConfigured()) {
      return this.demo.getConversations(user.id);
    }
    return this.remoteConversations();
  });

  readonly serviceGroupChat = computed(() =>
    this.conversations().find((c) => c.type === 'service_group') ?? null,
  );

  readonly directChats = computed(() =>
    this.conversations().filter((c) => c.type === 'direct'),
  );

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      if (user && this.api.isConfigured()) {
        void this.refreshRemoteChats();
      } else if (!user && this.api.isConfigured()) {
        this.remoteConversations.set([]);
        this.remoteMessages.set({});
      }
      if (this.offline.isOnline() && user) {
        void this.flushQueuedMessages();
      }
    });
  }

  getMessages(conversationId: string): ChatMessage[] {
    const base = this.api.isConfigured()
      ? (this.remoteMessages()[conversationId] ?? [])
      : this.demo.getMessages(conversationId);

    const queued: ChatMessage[] = this.offline
      .queue()
      .filter(
        (item): item is QueuedChatMessage =>
          item.kind === 'message' && item.conversationId === conversationId,
      )
      .map((item) => ({
        id: item.localId,
        conversationId: item.conversationId,
        senderId: this.auth.currentUser()?.id ?? '',
        senderName: this.auth.currentUser()?.fullName ?? 'You',
        body: item.body,
        createdAt: item.clientCreatedAt,
        queuedOffline: true,
      }));
    return [...base, ...queued];
  }

  async refreshRemoteChats(): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<ChatsResponse>('chats');
      this.remoteConversations.set(res.conversations ?? []);
      this.remoteMessages.set(res.messages ?? {});
    } catch {
      // Ignore transient chat fetch failures
    }
  }

  async openDirectChat(otherUserId: string): Promise<string> {
    const user = this.auth.currentUser();
    if (!user) throw new Error('Authentication required');
    if (!this.api.isConfigured()) {
      return this.demo.ensureDirectConversation(user.id, otherUserId);
    }
    const res = await this.api.request<DirectChatResponse>('chats/direct', {
      method: 'POST',
      body: { otherUserId },
    });
    this.remoteConversations.set(res.conversations ?? []);
    this.remoteMessages.set(res.messages ?? {});
    return res.conversationId;
  }

  async sendMessage(
    conversationId: string,
    body: string,
    options?: { marksAbsent?: boolean },
  ): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;
    const trimmed = body.trim();
    if (!trimmed) return;

    if (!this.offline.isOnline()) {
      this.offline.enqueueMessage(conversationId, trimmed);
      if (options?.marksAbsent && user.role === 'student') {
        this.offline.enqueueRideEvent(user.id, 'absent', trimmed);
      }
      this.toast.show('Offline: message queued and will send on reconnect', 'warning');
      return;
    }

    if (!this.api.isConfigured()) {
      this.demo.sendMessage(conversationId, user.id, trimmed);
      if (options?.marksAbsent && user.role === 'student' && this.auth.studentDetails()?.driverId) {
        this.demo.markRideEvent(user.id, user.id, 'absent', 'Reported not riding via chat');
        this.toast.show('Driver notified that you will not be riding today', 'info');
      }
      return;
    }

    const res = await this.api.request<SendMessageResponse>('chats/messages', {
      method: 'POST',
      body: {
        conversationId,
        body: trimmed,
        marksAbsent: options?.marksAbsent ?? false,
      },
    });
    this.remoteConversations.set(res.conversations ?? []);
    this.remoteMessages.set(res.messages ?? {});

    if (res.absentMarked) {
      await this.auth.refreshCurrentProfile();
    }
  }

  async flushQueuedMessages(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;
    const pending = this.offline.queue().filter((i) => i.kind === 'message');
    for (const item of pending) {
      if (item.kind !== 'message') continue;
      if (!this.api.isConfigured()) {
        this.demo.sendMessage(item.conversationId, user.id, item.body, item.clientCreatedAt);
      } else {
        const res = await this.api.request<SendMessageResponse>('chats/messages', {
          method: 'POST',
          body: {
            conversationId: item.conversationId,
            body: item.body,
            clientCreatedAt: item.clientCreatedAt,
          },
        });
        this.remoteConversations.set(res.conversations ?? []);
        this.remoteMessages.set(res.messages ?? {});
      }
      this.offline.remove(item.localId);
    }
  }
}
