import { Routes } from '@angular/router';
import { adminGuard, redirectIfAuthenticatedGuard } from './core/admin.guard';
import { AdminLayoutComponent } from './layout/admin-layout/admin-layout';
import { provideMessageNotifications } from './messages/message-notifications';
import { provideOrderNotifications } from './orders/order-notifications';
import { AdminLoginPageComponent } from './login/admin-login-page/admin-login-page';
import { AdminDashboardPageComponent } from './dashboard/admin-dashboard-page/admin-dashboard-page';
import { AdminProductsPageComponent } from './products/admin-products-page/admin-products-page';
import {
  AdminProductFormPageComponent,
  productFormCanDeactivateGuard,
} from './products/admin-product-form-page/admin-product-form-page';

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
    providers: [provideMessageNotifications(), provideOrderNotifications()],
    children: [
      { path: '', component: AdminDashboardPageComponent, title: 'Dashboard – Admin panel' },
      {
        path: 'proizvodi',
        component: AdminProductsPageComponent,
        title: 'Svi proizvodi – Admin panel',
      },
      {
        path: 'proizvodi/novi',
        component: AdminProductFormPageComponent,
        canDeactivate: [productFormCanDeactivateGuard],
        title: 'Dodaj proizvod – Admin panel',
      },
      {
        path: 'proizvodi/:id/uredi',
        component: AdminProductFormPageComponent,
        canDeactivate: [productFormCanDeactivateGuard],
        title: 'Uredi proizvod – Admin panel',
      },
      {
        path: 'narudzbe',
        loadComponent: () =>
          import('./orders/admin-orders-page/admin-orders-page').then((m) => m.AdminOrdersPageComponent),
        title: 'Narudžbe – Admin panel',
      },
      {
        path: 'narudzbe/:id',
        loadComponent: () =>
          import('./orders/admin-order-detail-page/admin-order-detail-page').then(
            (m) => m.AdminOrderDetailPageComponent,
          ),
        title: 'Narudžba – Admin panel',
      },
      {
        path: 'poruke',
        loadComponent: () =>
          import('./messages/admin-messages-page/admin-messages-page').then((m) => m.AdminMessagesPageComponent),
        title: 'Poruke – Admin panel',
      },
      {
        path: 'poruke/:id',
        loadComponent: () =>
          import('./messages/admin-message-detail-page/admin-message-detail-page').then(
            (m) => m.AdminMessageDetailPageComponent,
          ),
        title: 'Poruka – Admin panel',
      },
    ],
  },
];
