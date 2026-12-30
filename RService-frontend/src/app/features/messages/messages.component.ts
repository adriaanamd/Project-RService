import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ChatService } from '../../core/services/chat.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-messages',
  standalone: true,
  templateUrl: './messages.component.html',
  styleUrl: './messages.component.scss',
})
export class MessagesComponent {
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly chat = inject(ChatService);
  private readonly toast = inject(ToastService);

  readonly showComposeModal = signal(false);

  readonly composeContacts = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return [];
    if (user.role === 'student') {
      const drv = this.auth.assignedDriver();
      return drv ? [{ userId: drv.driverId, label: `Driver: ${drv.fullName}` }] : [];
    }
    if (user.role === 'driver') {
      return this.auth.assignedStudents().map((s) => ({
        userId: s.userId,
        label: `${s.fullName} (${s.gradeSection || 'Student'})`,
      }));
    }
    return [];
  });

  openConversation(conversationId: string): void {
    void this.router.navigate(['/app/messages', conversationId]);
  }

  async startDirectChat(otherUserId: string): Promise<void> {
    try {
      const convId = await this.chat.openDirectChat(otherUserId);
      this.showComposeModal.set(false);
      this.openConversation(convId);
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to start chat', 'error');
    }
  }
}
