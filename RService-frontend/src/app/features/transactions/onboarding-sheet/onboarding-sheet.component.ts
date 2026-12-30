import { Component, inject, input, output } from '@angular/core';
import { AssignedStudentItem } from '../../../core/models/user.model';
import { RideService } from '../../../core/services/ride.service';

@Component({
  selector: 'app-onboarding-sheet',
  standalone: true,
  template: `
    @if (open()) {
      <div class="rs-sheet-backdrop" (click)="closed.emit()">
        <section
          class="rs-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="On Boarding"
          data-testid="onboarding-sheet"
          (click)="$event.stopPropagation()"
        >
          <header class="rs-sheet-header">
            <button type="button" class="rs-sheet-close" data-testid="onboarding-close" (click)="closed.emit()">
              CLOSE
            </button>
            <h2>On Boarding</h2>
          </header>

          <div class="rs-sheet-handle" aria-hidden="true"></div>

          <div class="rs-sheet-list">
            @for (stu of students(); track stu.userId) {
              <div class="rs-student-card" [attr.data-testid]="'onboarding-student-' + stu.userId">
                <div class="rs-student-left">
                  <span class="rs-student-avatar">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="8.5" r="3" fill="#ffffff" />
                      <path d="M5.5 19.2a6.5 6.5 0 0 1 13 0" fill="#ffffff" />
                    </svg>
                  </span>
                  <div class="rs-student-meta">
                    <strong>{{ stu.fullName }}</strong>
                    @if (stu.isAbsentToday) {
                      <span class="rs-absent-pill" data-testid="absent-flag">Not Riding Today</span>
                    } @else if (stu.gradeSection) {
                      <span class="rs-grade-sub">{{ stu.gradeSection }}</span>
                    }
                  </div>
                </div>

                <div class="rs-student-actions">
                  <button
                    type="button"
                    class="rs-pill-pickup"
                    [attr.data-testid]="'pickup-btn-' + stu.userId"
                    (click)="markPickup(stu.userId)"
                  >
                    Pick Up
                  </button>
                  <button
                    type="button"
                    class="rs-pill-drop"
                    [attr.data-testid]="'drop-btn-' + stu.userId"
                    (click)="markDrop(stu.userId)"
                  >
                    Drop
                  </button>
                </div>
              </div>
            } @empty {
              <p class="rs-empty-sheet">No students assigned to your service yet.</p>
            }
          </div>
        </section>
      </div>
    }
  `,
  styles: [
    `
      .rs-sheet-backdrop {
        position: absolute;
        inset: 0;
        background: rgba(12, 26, 36, 0.45);
        z-index: 800;
        display: flex;
        align-items: flex-end;
      }
      .rs-sheet {
        width: 100%;
        max-height: 76%;
        background: #ffffff;
        border-top-left-radius: 20px;
        border-top-right-radius: 20px;
        padding: 14px 16px 28px;
        box-shadow: 0 -10px 30px rgba(0, 0, 0, 0.25);
        display: flex;
        flex-direction: column;
        overflow-y: auto;
      }
      .rs-sheet-header {
        display: flex;
        align-items: center;
        gap: 14px;
        margin-bottom: 10px;
      }
      .rs-sheet-header h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 500;
        color: #4f5861;
      }
      .rs-sheet-close {
        border: none;
        background: none;
        padding: 4px;
        font-size: 12px;
        font-weight: 600;
        color: #6b7680;
        cursor: pointer;
      }
      .rs-sheet-handle {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: #4d4d4d;
        margin-bottom: 14px;
        opacity: 0.78;
      }
      .rs-sheet-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .rs-student-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 11px 12px;
        border-radius: 10px;
        border: 1px solid #d9dee2;
        background: #ffffff;
        box-shadow: 0 2px 6px rgba(15, 35, 50, 0.06);
      }
      .rs-student-left {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .rs-student-avatar {
        width: 30px;
        height: 30px;
        border-radius: 50%;
        background: #1d4e5f;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .rs-student-avatar svg {
        width: 17px;
        height: 17px;
      }
      .rs-student-meta {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .rs-student-meta strong {
        font-size: 13px;
        font-weight: 600;
        color: #1c2833;
      }
      .rs-grade-sub {
        font-size: 11px;
        color: #77828d;
      }
      .rs-absent-pill {
        display: inline-block;
        margin-top: 2px;
        padding: 1px 6px;
        border-radius: 999px;
        background: #fff3cd;
        color: #9b6c00;
        font-size: 10px;
        font-weight: 700;
      }
      .rs-student-actions {
        display: flex;
        gap: 6px;
        flex-shrink: 0;
      }
      .rs-pill-pickup,
      .rs-pill-drop {
        border: none;
        border-radius: 999px;
        padding: 6px 12px;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .rs-pill-pickup {
        background: var(--rs-pickup-bg);
        color: var(--rs-pickup-text);
      }
      .rs-pill-drop {
        background: var(--rs-drop-bg);
        color: var(--rs-drop-text);
      }
      .rs-empty-sheet {
        text-align: center;
        font-size: 13px;
        color: #77828d;
        margin: 18px 0;
      }
    `,
  ],
})
export class OnboardingSheetComponent {
  private readonly rideService = inject(RideService);

  readonly open = input(false);
  readonly students = input<AssignedStudentItem[]>([]);
  readonly closed = output<void>();

  async markPickup(studentId: string): Promise<void> {
    await this.rideService.markEvent(studentId, 'pickup');
  }

  async markDrop(studentId: string): Promise<void> {
    await this.rideService.markEvent(studentId, 'drop');
  }
}
