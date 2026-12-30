import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-feedback',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './feedback.component.html',
  styleUrl: './feedback.component.scss',
})
export class FeedbackComponent {
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);
  readonly feedbackService = inject(FeedbackService);
  private readonly toast = inject(ToastService);

  readonly comment = signal('');

  goBack(): void {
    void this.router.navigateByUrl('/app/transactions');
  }

  async submit(): Promise<void> {
    try {
      await this.feedbackService.submitFeedback(this.comment());
      this.comment.set('');
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Unable to submit feedback', 'error');
    }
  }
}
