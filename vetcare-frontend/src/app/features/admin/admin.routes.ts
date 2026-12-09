import { Routes } from '@angular/router';
import { adminGuard, redirectIfAuthenticatedGuard } from './core/admin.guard';
import { AdminLayoutComponent } from './layout/admin-layout/admin-layout';
import { AdminLoginPageComponent } from './login/admin-login-page/admin-login-page';
import { AdminDashboardPageComponent } from './dashboard/admin-dashboard-page/admin-dashboard-page';
import { AdminPlaceholderPageComponent } from './products/admin-placeholder-page/admin-placeholder-page';
import { AdminProductsPageComponent } from './products/admin-products-page/admin-products-page';

export const ADMIN_ROUTES: Routes = [
  {
    path: 'prijava',
    component: AdminLoginPageComponent,
    canActivate: [redirectIfAuthenticatedGuard],
    title: 'Prijava – Admin panel',
  },
  {
    path: '',
    component: AdminLayoutComponent,
    canActivate: [adminGuard],
    children: [
      { path: '', component: AdminDashboardPageComponent, title: 'Dashboard – Admin panel' },
      {
        path: 'proizvodi',
        component: AdminProductsPageComponent,
        title: 'Svi proizvodi – Admin panel',
      },
      {
        path: 'proizvodi/novi',
        component: AdminPlaceholderPageComponent,
        data: { heading: 'Dodaj proizvod' },
        title: 'Dodaj proizvod – Admin panel',
      },
      {
        path: 'proizvodi/:id/uredi',
        component: AdminPlaceholderPageComponent,
        data: { heading: 'Uredi proizvod' },
        title: 'Uredi proizvod – Admin panel',
      },
    ],
  },
];
