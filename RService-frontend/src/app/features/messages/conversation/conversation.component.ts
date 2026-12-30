import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { RSERVICE_QUICK_REPLIES } from '../../../core/constants/quick-replies';
import { QuickReplyOption } from '../../../core/models/chat.model';
import { AuthService } from '../../../core/services/auth.service';
import { ChatService } from '../../../core/services/chat.service';
import { ToastService } from '../../../core/services/toast.service';
import { UnreadTrackerService } from '../../../core/services/unread-tracker.service';

@Component({
  selector: 'app-conversation',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './conversation.component.html',
  styleUrl: './conversation.component.scss',
})
export class ConversationComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly chat = inject(ChatService);
  private readonly toast = inject(ToastService);
  private readonly unread = inject(UnreadTrackerService);

  readonly quickReplies = RSERVICE_QUICK_REPLIES;
  readonly showQuickPopup = signal(false);
  readonly draft = signal('');
  readonly spotPromptOpen = signal(false);
  readonly pickupSpot = signal('');

  readonly conversationId = computed(() => this.route.snapshot.paramMap.get('id') ?? '');

  readonly conversationTitle = computed(() => {
    const conv = this.chat.conversations().find((c) => c.id === this.conversationId());
    if (!conv) return 'Conversation';
    return conv.title.replace(/^Driver:\s*/i, '');
  });

  readonly messages = computed(() => this.chat.getMessages(this.conversationId()));

  constructor() {
    effect(() => {
      const id = this.conversationId();
      this.messages();
      if (id) untracked(() => this.unread.markRead(id));
    });
  }

  goBack(): void {
    void this.router.navigateByUrl('/app/messages');
  }

  async sendText(): Promise<void> {
    const text = this.draft().trim();
    if (!text) return;
    this.draft.set('');
    try {
      await this.chat.sendMessage(this.conversationId(), text);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Message failed', 'error');
    }
  }

  async chooseQuickReply(option: QuickReplyOption): Promise<void> {
    this.showQuickPopup.set(false);
    if (option.requiresSpotInput) {
      this.spotPromptOpen.set(true);
      return;
    }

    try {
      await this.chat.sendMessage(this.conversationId(), option.template, {
        marksAbsent: option.marksAbsent,
      });
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Failed to send quick reply', 'error');
    }
  }

  async sendPickupSpot(): Promise<void> {
    const spot = this.pickupSpot().trim();
    if (!spot) return;
    const message = `📍 Please pick me up at ${spot}.`;
    this.pickupSpot.set('');
    this.spotPromptOpen.set(false);
    await this.chat.sendMessage(this.conversationId(), message);
  }
}
