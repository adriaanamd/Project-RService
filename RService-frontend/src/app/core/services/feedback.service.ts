import { Injectable, computed, inject } from '@angular/core';
import { ServiceFeedback } from '../models/feedback.model';
import { AuthService } from './auth.service';
import { DemoStoreService } from './demo-store.service';
import { SupabaseService } from './supabase.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class FeedbackService {
  private readonly auth = inject(AuthService);
  private readonly demo = inject(DemoStoreService);
  private readonly supabase = inject(SupabaseService);
  private readonly toast = inject(ToastService);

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
    return this.demo.getFeedbackForDriver(drv.driverId);
  });

  async submitFeedback(comment: string, rating?: number): Promise<void> {
    const user = this.auth.currentUser();
    const drv = this.targetDriver();
    if (!user || !drv) {
      throw new Error('Join a service before submitting feedback');
    }
    if (!comment.trim()) {
      throw new Error('Please write a feedback comment');
    }

    if (!this.supabase.isConfigured() || !this.supabase.client) {
      this.demo.submitFeedback(user.id, drv.driverId, comment, rating);
      this.toast.show('Feedback submitted. Thank you!', 'success');
      return;
    }

    const { error } = await this.supabase.client.from('feedback').insert({
      student_id: user.id,
      driver_id: drv.driverId,
      comment: comment.trim(),
      rating: rating ?? null,
    });
    if (error) throw new Error(error.message);
    this.toast.show('Feedback submitted. Thank you!', 'success');
  }
}
