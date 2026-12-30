import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-service-capacity-badge',
  standalone: true,
  template: `
    <span class="rs-cap-pill" [class.is-full]="isFull()">
      {{ occupied() }} / {{ capacity() }} seats
    </span>
  `,
  styles: [
    `
      .rs-cap-pill {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(100, 199, 142, 0.22);
        color: #b7f5d0;
        font-size: 11px;
        font-weight: 700;
      }
      .rs-cap-pill.is-full {
        background: rgba(224, 82, 82, 0.26);
        color: #ffb8b8;
      }
    `,
  ],
})
export class ServiceCapacityBadgeComponent {
  readonly occupied = input(0);
  readonly capacity = input(7);
  readonly isFull = computed(() => this.occupied() >= this.capacity());
}
