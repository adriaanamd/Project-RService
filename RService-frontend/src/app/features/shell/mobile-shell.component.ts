import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { BottomNavComponent } from '../../shared/components/bottom-nav/bottom-nav.component';

@Component({
  selector: 'app-mobile-shell',
  standalone: true,
  imports: [RouterOutlet, BottomNavComponent],
  template: `
    <div class="rs-mobile-viewport">
      <div class="rs-phone-shell rs-app-shell">
        <div class="rs-app-body">
          <router-outlet />
        </div>
        <app-bottom-nav />
      </div>
    </div>
  `,
  styles: [
    `
      .rs-app-shell {
        position: relative;
      }
      .rs-app-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
      }
    `,
  ],
})
export class MobileShellComponent {}
