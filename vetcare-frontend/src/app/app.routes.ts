import { Routes } from '@angular/router';
import { PublicLayoutComponent } from './layout/public-layout/public-layout';
import { HomeComponent } from './features/home/home/home';
import { ProductDetailPageComponent } from './features/product-detail/product-detail-page/product-detail-page';

export const routes: Routes = [
  {
    path: '',
    component: PublicLayoutComponent,
    children: [
      { path: '', component: HomeComponent, title: 'Vetcare – Veterinarska apoteka' },
      {
        path: 'o-nama',
        loadComponent: () =>
          import('./features/about/about-page/about-page').then((m) => m.AboutPageComponent),
        title: 'O nama – Vetcare',
      },
      {
        path: 'proizvodi',
        loadComponent: () =>
          import('./features/catalog/catalog-page/catalog-page').then((m) => m.CatalogPageComponent),
        title: 'Proizvodi – Vetcare',
      },
      {
        path: 'akcije',
        loadComponent: () =>
          import('./features/catalog/catalog-page/catalog-page').then((m) => m.CatalogPageComponent),
        data: { saleMode: true },
        title: 'Akcije – Vetcare',
      },
      {
        path: 'kontakt',
        loadComponent: () =>
          import('./features/contact/contact-page/contact-page').then((m) => m.ContactPageComponent),
        title: 'Kontakt – Vetcare',
      },
      {
        path: 'kupovina',
        loadComponent: () =>
          import('./features/shopping-instructions/shopping-instructions-page/shopping-instructions-page').then(
            (m) => m.ShoppingInstructionsPageComponent,
          ),
        title: 'Kupovina – Vetcare',
      },
      {
        path: 'korpa',
        loadComponent: () => import('./features/cart/cart-page/cart-page').then((m) => m.CartPageComponent),
        title: 'Korpa – Vetcare',
      },
      {
        path: 'narudzba',
        loadComponent: () =>
          import('./features/checkout/checkout-page/checkout-page').then((m) => m.CheckoutPageComponent),
        title: 'Podaci za narudžbu – Vetcare',
      },
      {
        path: 'proizvodi/:slug',
        component: ProductDetailPageComponent,
      },
    ],
  },
  {
    path: 'admin',
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: '**',
    component: PublicLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/not-found/not-found-page/not-found-page').then((m) => m.NotFoundPageComponent),
        title: 'Stranica nije pronađena – Vetcare',
        data: { noindex: true },
      },
    ],
  },
];
