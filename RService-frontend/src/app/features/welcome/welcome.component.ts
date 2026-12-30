import { Component, HostListener, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-welcome',
  standalone: true,
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.scss',
})
export class WelcomeComponent {
  private readonly router = inject(Router);
  readonly activeSlide = signal(0);
  private pointerStartX: number | null = null;

  nextSlide(): void {
    this.activeSlide.update((idx) => (idx < 2 ? idx + 1 : 2));
  }

  prevSlide(): void {
    this.activeSlide.update((idx) => (idx > 0 ? idx - 1 : 0));
  }

  onPointerDown(event: PointerEvent): void {
    this.pointerStartX = event.clientX;
  }

  onPointerUp(event: PointerEvent): void {
    if (this.pointerStartX === null) return;
    const dx = event.clientX - this.pointerStartX;
    this.pointerStartX = null;
    if (dx < -40) this.nextSlide();
    else if (dx > 40) this.prevSlide();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight') this.nextSlide();
    else if (event.key === 'ArrowLeft') this.prevSlide();
  }

  getStarted(): void {
    void this.router.navigateByUrl('/signup');
  }
}
