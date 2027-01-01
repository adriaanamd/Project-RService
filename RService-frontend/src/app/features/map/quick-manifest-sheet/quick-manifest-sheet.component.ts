import { Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-quick-manifest-sheet',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (open()) {
      <div class="rs-manifest-scrim" (click)="close.emit()">
        <div class="rs-manifest-sheet" (click)="$event.stopPropagation()" data-testid="quick-manifest-sheet">
          <div class="rs-manifest-head">
            <div>
              <h3>Onboard Safety Manifest</h3>
              <p>Used for rescue headcounts across Android, iOS, and web devices.</p>
            </div>
            <button type="button" (click)="close.emit()" aria-label="Close manifest">✕</button>
          </div>

          <div class="rs-manifest-row">
            <label for="manifest-students">Students Onboard</label>
            <input
              id="manifest-students"
              type="number"
              min="0"
              max="60"
              [ngModel]="studentsDraft()"
              (ngModelChange)="studentsDraft.set($event)"
              data-testid="manifest-students-input"
            />
          </div>

          <div class="rs-manifest-row">
            <label for="manifest-teachers">Teachers / Chaperones</label>
            <input
              id="manifest-teachers"
              type="number"
              min="0"
              max="10"
              [ngModel]="teachersDraft()"
              (ngModelChange)="teachersDraft.set($event)"
              data-testid="manifest-teachers-input"
            />
          </div>

          <div class="rs-manifest-total">
            Total Occupants (incl. Driver): <strong>{{ 1 + (+studentsDraft() || 0) + (+teachersDraft() || 0) }}</strong>
          </div>

          <button
            type="button"
            class="rs-manifest-save"
            data-testid="manifest-save-btn"
            (click)="saveManifest()"
          >
            Save Onboard Count
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .rs-manifest-scrim {
      position: fixed;
      inset: 0;
      z-index: 1150;
      background: rgba(15, 23, 30, 0.55);
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding: 12px;
    }

    .rs-manifest-sheet {
      width: 100%;
      max-width: 420px;
      background: #ffffff;
      border-radius: 12px;
      padding: 18px;
      box-shadow: 0 -8px 28px rgba(0, 0, 0, 0.22);
    }

    .rs-manifest-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 10px;
      margin-bottom: 14px;

      h3 {
        margin: 0;
        font-size: 15px;
        color: var(--rs-deep-blue);
      }

      p {
        margin: 3px 0 0;
        font-size: 12px;
        color: #667582;
      }

      button {
        border: none;
        background: transparent;
        font-size: 16px;
        cursor: pointer;
        color: #5f6c78;
      }
    }

    .rs-manifest-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;

      label {
        font-size: 13px;
        font-weight: 600;
        color: #1a2129;
      }

      input {
        width: 84px;
        height: 36px;
        border: 1px solid #cfd8df;
        border-radius: 6px;
        padding: 0 10px;
        font-size: 14px;
        font-weight: 700;
        text-align: center;
      }
    }

    .rs-manifest-total {
      padding: 10px 12px;
      border-radius: 6px;
      background: #eef6f9;
      color: var(--rs-deep-blue);
      font-size: 12.5px;
      margin: 12px 0;
    }

    .rs-manifest-save {
      width: 100%;
      border: none;
      border-radius: 8px;
      background: var(--rs-deep-blue);
      color: #ffffff;
      padding: 11px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
  `,
})
export class QuickManifestSheetComponent {
  readonly open = input<boolean>(false);
  readonly students = input<number>(0);
  readonly teachers = input<number>(0);
  readonly close = output<void>();
  readonly save = output<{ teachers: number; students: number }>();

  readonly studentsDraft = signal(0);
  readonly teachersDraft = signal(0);

  constructor() {
    effect(() => {
      if (this.open()) {
        this.studentsDraft.set(this.students());
        this.teachersDraft.set(this.teachers());
      }
    });
  }

  saveManifest(): void {
    this.save.emit({
      teachers: Math.max(0, Math.min(10, Number(this.teachersDraft()) || 0)),
      students: Math.max(0, Math.min(60, Number(this.studentsDraft()) || 0)),
    });
    this.close.emit();
  }
}
