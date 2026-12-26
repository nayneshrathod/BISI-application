import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { AppShellComponent } from './core/layout/app-shell.component';

export const routes: Routes = [
  {
    path: 'auth/login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then((m) => m.LoginComponent),
    title: 'Login — BISI Manager',
  },
  {
    path: '',
    component: AppShellComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
        title: 'Dashboard — BISI Manager',
      },
      {
        path: 'bisi-groups',
        loadComponent: () =>
          import('./features/bisi-groups/bisi-groups-list.component').then(
            (m) => m.BisiGroupsListComponent
          ),
        title: 'BISI Groups — BISI Manager',
      },
      {
        path: 'bisi-groups/:id',
        loadComponent: () =>
          import('./features/bisi-groups/bisi-group-detail.component').then(
            (m) => m.BisiGroupDetailComponent
          ),
        title: 'Group Detail — BISI Manager',
      },
      {
        path: 'cycles',
        loadComponent: () =>
          import('./features/cycles/cycles.component').then((m) => m.CyclesComponent),
        title: 'Cycles — BISI Manager',
      },
      {
        path: 'payments',
        loadComponent: () =>
          import('./features/payments/payments.component').then((m) => m.PaymentsComponent),
        title: 'Payments — BISI Manager',
      },
      {
        path: 'lucky-draw',
        loadComponent: () =>
          import('./features/lucky-draw/lucky-draw.component').then((m) => m.LuckyDrawComponent),
        title: 'Lucky Draw — BISI Manager',
      },
      {
        path: 'payouts',
        loadComponent: () =>
          import('./features/payouts/payouts.component').then((m) => m.PayoutsComponent),
        title: 'Payouts — BISI Manager',
      },
      {
        path: 'members',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/members/members.component').then((m) => m.MembersComponent),
        title: 'Members — BISI Manager',
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/notifications/notifications.component').then(
            (m) => m.NotificationsComponent
          ),
        title: 'Notifications — BISI Manager',
      },
      {
        path: 'reports',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/reports/reports.component').then((m) => m.ReportsComponent),
        title: 'Reports — BISI Manager',
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/profile.component').then((m) => m.ProfileComponent),
        title: 'My Profile & KYC — BISI Manager',
      },
      {
        path: 'privacy-policy',
        loadComponent: () =>
          import('./features/legal/privacy-policy.component').then((m) => m.PrivacyPolicyComponent),
        title: 'Privacy Policy — BISI Manager',
      },
      {
        path: 'terms',
        loadComponent: () =>
          import('./features/legal/terms.component').then((m) => m.TermsComponent),
        title: 'Terms & Conditions — BISI Manager',
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./features/legal/contact.component').then((m) => m.ContactComponent),
        title: 'Contact Us — BISI Manager',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
