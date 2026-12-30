import { Injectable, computed, effect, inject, signal } from '@angular/core';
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

  private readonly remoteConversations = signal<ConversationSummary[]>([]);
  private readonly remoteMessages = signal<Record<string, ChatMessage[]>>({});

  readonly conversations = computed<ConversationSummary[]>(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    if (!this.supabase.isConfigured()) {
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
      if (user && this.supabase.isConfigured()) {
        void this.refreshRemoteChats();
      }
      if (this.offline.isOnline() && user) {
        void this.flushQueuedMessages();
      }
    });
  }

  getMessages(conversationId: string): ChatMessage[] {
    const base = this.supabase.isConfigured()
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
    const client = this.supabase.client;
    const user = this.auth.currentUser();
    if (!client || !user) return;

    const { data: convs } = await client
      .from('conversations')
      .select('id, driver_id, type, title, conversation_members(user_id, profiles(full_name, role))');

    const { data: msgs } = await client
      .from('messages')
      .select('id, conversation_id, sender_id, body, created_at, profiles(full_name)')
      .order('created_at', { ascending: true });

    const groupedMsgs: Record<string, ChatMessage[]> = {};
    for (const m of (msgs as Array<Record<string, unknown>>) ?? []) {
      const cid = String(m['conversation_id']);
      const senderProf = m['profiles'] as { full_name?: string } | null;
      groupedMsgs[cid] = groupedMsgs[cid] ?? [];
      groupedMsgs[cid].push({
        id: String(m['id']),
        conversationId: cid,
        senderId: String(m['sender_id']),
        senderName: senderProf?.full_name ?? 'User',
        body: String(m['body']),
        createdAt: String(m['created_at']),
      });
    }
    this.remoteMessages.set(groupedMsgs);

    const summaries: ConversationSummary[] = ((convs as Array<Record<string, unknown>>) ?? []).map(
      (c) => {
        const cid = String(c['id']);
        const list = groupedMsgs[cid] ?? [];
        const last = list[list.length - 1];
        const members = (c['conversation_members'] as Array<Record<string, unknown>>) ?? [];
        if (c['type'] === 'service_group') {
          return {
            id: cid,
            driverId: String(c['driver_id']),
            type: 'service_group',
            title: String(c['title'] ?? 'Service'),
            subtitle: 'Service Chat',
            lastMessage: last?.body,
            lastMessageAt: last?.createdAt,
            unreadCount: 0,
          };
        }
        const peer = members.find((m) => String(m['user_id']) !== user.id);
        const peerProf = peer?.['profiles'] as { full_name?: string; role?: string } | undefined;
        const prefix = peerProf?.role === 'driver' ? 'Driver: ' : '';
        return {
          id: cid,
          driverId: String(c['driver_id']),
          type: 'direct',
          title: `${prefix}${peerProf?.full_name ?? 'Member'}`,
          peerUserId: peer ? String(peer['user_id']) : undefined,
          lastMessage: last?.body,
          lastMessageAt: last?.createdAt,
          unreadCount: 0,
        };
      },
    );
    this.remoteConversations.set(summaries);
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
    await this.refreshRemoteChats();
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
      await this.auth.refreshCurrentProfile();
    }
    await this.refreshRemoteChats();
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
    if (pending.length > 0 && this.supabase.isConfigured()) {
      await this.refreshRemoteChats();
    }
  }
}
