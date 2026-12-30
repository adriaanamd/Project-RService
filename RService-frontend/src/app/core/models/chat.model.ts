export type ConversationType = 'service_group' | 'direct';

export interface ConversationSummary {
  id: string;
  driverId: string;
  type: ConversationType;
  title: string;
  subtitle?: string;
  peerUserId?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
  queuedOffline?: boolean;
}

export interface QuickReplyOption {
  id: string;
  emoji: string;
  label: string;
  template: string;
  requiresSpotInput?: boolean;
  marksAbsent?: boolean;
}
