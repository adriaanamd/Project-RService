import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { GoogleComingSoonBtnComponent } from '../../../shared/components/google-coming-soon-btn/google-coming-soon-btn.component';

@Component({
  selector: 'app-signin',
  standalone: true,
  imports: [FormsModule, RouterLink, GoogleComingSoonBtnComponent],
  templateUrl: './signin.component.html',
  styleUrl: './signin.component.scss',
})
export class SigninComponent {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly email = signal('');
  readonly password = signal('');
  readonly errorText = signal('');
  readonly showForgotModal = signal(false);
  readonly resetEmail = signal('');
  readonly showDemoDrawer = signal(false);

  get loading(): boolean {
    return this.auth.loading();
  }

  async submit(): Promise<void> {
    this.errorText.set('');
    if (!this.email().trim() || !this.password()) {
      this.errorText.set('Please enter your email and password.');
      return;
    }

    try {
      const user = await this.auth.signIn(this.email(), this.password());
      this.toast.show(`Welcome back, ${user.fullName}`, 'success');
      await this.router.navigateByUrl(user.role === 'admin' ? '/admin' : '/app/map');
    } catch (err) {
      this.errorText.set(err instanceof Error ? err.message : 'Sign in failed');
    }
  }

  async quickDemoLogin(email: string): Promise<void> {
    this.email.set(email);
    this.password.set('RService2026!');
    await this.submit();
  }

  async submitReset(): Promise<void> {
    if (!this.resetEmail().trim()) return;
    try {
      await this.auth.sendPasswordReset(this.resetEmail());
      this.showForgotModal.set(false);
      this.toast.show('If that account exists, a password reset link was sent.', 'info');
    } catch (err) {
      this.toast.show(err instanceof Error ? err.message : 'Reset failed', 'error');
    }
  }
}
