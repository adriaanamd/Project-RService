import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ServiceFeedback } from '../models/feedback.model';
import { ApiClientService } from './api-client.service';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly api = inject(ApiClientService);
  private readonly toast = inject(ToastService);

  private readonly remoteFeedbacks = signal<ServiceFeedback[]>([]);

  readonly targetDriver = computed(() => {
    const user = this.auth.currentUser();
    if (!user) return null;
    if (user.role === 'driver') {
      return { driverId: user.id, fullName: user.fullName };
    }
    if (user.role === 'student') {
      const drv = this.auth.assignedDriver();
      return drv ? { driverId: drv.driverId, fullName: drv.fullName } : null;
    }
    if (user.role === 'parent') {
      const firstLinked = this.auth.parentLinks().find((l) => l.status === 'approved' && l.driverId);
      return firstLinked?.driverId
        ? { driverId: firstLinked.driverId, fullName: firstLinked.driverName ?? 'Driver' }
        : null;
    }
    return null;
  });

  readonly serviceFeedbacks = computed<ServiceFeedback[]>(() => {
    const drv = this.targetDriver();
    if (!drv) return [];
    if (!this.api.isConfigured()) {
      return this.demo.getFeedbackForDriver(drv.driverId);
    }
    return this.remoteFeedbacks();
  });

  constructor() {
    effect(() => {
      const drv = this.targetDriver();
      if (drv && this.api.isConfigured()) {
        void this.refreshRemoteFeedback(drv.driverId);
      } else if (!drv && this.api.isConfigured()) {
        this.remoteFeedbacks.set([]);
      }
    });
  }

  async refreshRemoteFeedback(driverId: string): Promise<void> {
    if (!this.api.isConfigured() || !this.api.session()) return;
    try {
      const res = await this.api.request<{ feedbacks: ServiceFeedback[] }>('feedback', {
        query: { driverId },
      });
      this.remoteFeedbacks.set(res.feedbacks ?? []);
    } catch {
      // Ignore transient feedback fetch errors
    }
  }

  async submitFeedback(comment: string, rating?: number): Promise<void> {
    const user = this.auth.currentUser();
    const drv = this.targetDriver();
    if (!user || !drv) {
      throw new Error('Join a service before submitting feedback');
    }
    if (!comment.trim()) {
      throw new Error('Please write a feedback comment');
    }

    if (!this.api.isConfigured()) {
      this.demo.submitFeedback(user.id, drv.driverId, comment, rating);
      this.toast.show('Feedback submitted. Thank you!', 'success');
      return;
    }

    const res = await this.api.request<{ feedbacks: ServiceFeedback[] }>('feedback', {
      method: 'POST',
      body: {
        driverId: drv.driverId,
        comment: comment.trim(),
        rating: rating ?? null,
      },
    });
    this.remoteFeedbacks.set(res.feedbacks ?? []);
    this.toast.show('Feedback submitted. Thank you!', 'success');
  }
}
