import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-triple-confirm-modal',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './triple-confirm-modal.component.html',
  styleUrl: './triple-confirm-modal.component.scss',
})
export class TripleConfirmModalComponent {
  readonly open = input(false);
  readonly title = input('Verify Sensitive Action');
  readonly summary = input('');
  readonly impacts = input<string[]>([]);
  readonly acknowledgeLabel = input('I understand the privacy and security impact of this action.');
  readonly expectedPhrase = input('CONFIRM');
  readonly finalActionLabel = input('Confirm Action');
  readonly danger = input(true);
  readonly busy = input(false);

  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  readonly step = signal<1 | 2 | 3>(1);
  readonly acknowledged = signal(false);
  readonly typedPhrase = signal('');

  readonly phraseMatches = computed(
    () => this.typedPhrase().trim() === this.expectedPhrase().trim(),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        this.step.set(1);
        this.acknowledged.set(false);
        this.typedPhrase.set('');
      }
    });
  }

  nextFromStep1(): void {
    this.step.set(2);
  }

  nextFromStep2(): void {
    if (!this.acknowledged()) return;
    this.step.set(3);
  }

  backStep(): void {
    const current = this.step();
    if (current > 1) {
      this.step.set((current - 1) as 1 | 2);
    }
  }

  submitFinal(): void {
    if (!this.acknowledged() || !this.phraseMatches() || this.busy()) return;
    this.confirmed.emit();
  }
}
