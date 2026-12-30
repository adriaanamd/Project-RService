import { Injectable, computed, effect, inject } from '@angular/core';
import { ChatMessage, ConversationSummary } from '../models/chat.model';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { OfflineQueueService, QueuedChatMessage } from './offline-queue.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly supabase = inject(SupabaseService);
  private readonly offline = inject(OfflineQueueService);
  private readonly toast = inject(ToastService);

  readonly conversations = computed<ConversationSummary[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    return this.demo.getConversations(user.id);
  });

  readonly serviceGroupChat = computed(() =>
    this.conversations().find((c) => c.type === 'service_group') ?? null,
  );

  readonly directChats = computed(() =>
    this.conversations().filter((c) => c.type === 'direct'),
  );

  constructor() {
    effect(() => {
      if (this.offline.isOnline() && this.auth.currentUser()) {
        void this.flushQueuedMessages();
      }
    });
  }

  getMessages(conversationId: string): ChatMessage[] {
    const base = this.demo.getMessages(conversationId);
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

  async openDirectChat(otherUserId: string): Promise<string> {
    const user = this.auth.currentUser();
    if (!user) throw new Error('Authentication required');
    if (!this.supabase.isConfigured() || !this.supabase.client) {
      return this.demo.ensureDirectConversation(user.id, otherUserId);
    }
    const { data, error } = await this.supabase.client.rpc('ensure_direct_conversation', {
      p_other_user_id: otherUserId,
    });
    if (error || !data) throw new Error(error?.message ?? 'Could not open chat');
    return String(data);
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

    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.sendMessage(conversationId, user.id, trimmed);
      if (options?.marksAbsent && user.role === 'student' && this.auth.studentDetails()?.driverId) {
        this.demo.markRideEvent(user.id, user.id, 'absent', 'Reported not riding via chat');
        this.toast.show('Driver notified that you will not be riding today', 'info');
      }
      return;
    }

    const { error } = await this.supabase.client.from('messages').insert({
      conversation_id: conversationId,
      sender_id: user.id,
      body: trimmed,
    });
    if (error) throw new Error(error.message);

    if (options?.marksAbsent && user.role === 'student') {
      await this.supabase.client.rpc('mark_ride_event', {
        p_student_id: user.id,
        p_type: 'absent',
        p_note: 'Reported not riding via chat',
      });
    }
  }

  async flushQueuedMessages(): Promise<void> {
    const user = this.auth.currentUser();
    if (!user) return;
    const pending = this.offline.queue().filter((i) => i.kind === 'message');
    for (const item of pending) {
      if (item.kind !== 'message') continue;
      if (!this.supabase.isConfigured() || !this.supabase.client) {
        this.demo.sendMessage(item.conversationId, user.id, item.body, item.clientCreatedAt);
      } else {
        await this.supabase.client.from('messages').insert({
          conversation_id: item.conversationId,
          sender_id: user.id,
          body: item.body,
          client_created_at: item.clientCreatedAt,
        });
      }
      this.offline.remove(item.localId);
    }
  }
}
