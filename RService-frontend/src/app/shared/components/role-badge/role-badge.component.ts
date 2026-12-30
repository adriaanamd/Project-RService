import { TitleCasePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { UserRole } from '../../../core/models/user.model';

@Component({
  selector: 'app-role-badge',
  standalone: true,
  imports: [TitleCasePipe],
  template: `<span class="rs-role-pill" [class]="'rs-role-pill--' + role()">{{ role() | titlecase }}</span>`,
  styles: [
    `
      .rs-role-pill {
        display: inline-block;
        padding: 2px 9px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 700;
      }
      .rs-role-pill--student {
        background: #e4f8ff;
        color: #205873;
      }
      .rs-role-pill--driver {
        background: #fff3cd;
        color: #8a6200;
      }
      .rs-role-pill--parent {
        background: #e6f7ee;
        color: #217349;
      }
      .rs-role-pill--admin {
        background: #f3e8ff;
        color: #5b21b6;
      }
    `,
  ],
})
export class RoleBadgeComponent {
  readonly role = input.required<UserRole>();
}
