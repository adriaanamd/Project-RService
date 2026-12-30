import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';
import { roleGuard } from './core/guards/role.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'welcome',
  },
  {
    path: 'welcome',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/welcome/welcome.component').then((m) => m.WelcomeComponent),
  },
  {
    path: 'signup',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/signup/signup.component').then((m) => m.SignupComponent),
  },
  {
    path: 'signin',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/signin/signin.component').then((m) => m.SigninComponent),
  },
  {
    path: 'app',
    canActivate: [authGuard, roleGuard(['student', 'driver', 'parent'])],
    loadComponent: () =>
      import('./features/shell/mobile-shell.component').then((m) => m.MobileShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'map' },
      {
        path: 'map',
        loadComponent: () => import('./features/map/map.component').then((m) => m.MapComponent),
      },
      {
        path: 'messages',
        loadComponent: () =>
          import('./features/messages/messages.component').then((m) => m.MessagesComponent),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./features/transactions/transactions.component').then(
            (m) => m.TransactionsComponent,
          ),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/settings/settings.component').then((m) => m.SettingsComponent),
      },
    ],
  },
  {
    path: 'app/messages/:id',
    canActivate: [authGuard, roleGuard(['student', 'driver', 'parent'])],
    loadComponent: () =>
      import('./features/messages/conversation/conversation.component').then(
        (m) => m.ConversationComponent,
      ),
  },
  {
    path: 'app/feedback',
    canActivate: [authGuard, roleGuard(['student', 'driver', 'parent'])],
    loadComponent: () =>
      import('./features/feedback/feedback.component').then((m) => m.FeedbackComponent),
  },
  {
    path: 'admin',
    canActivate: [authGuard, roleGuard(['admin'])],
    loadComponent: () =>
      import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: '**',
    redirectTo: 'welcome',
  },
];
