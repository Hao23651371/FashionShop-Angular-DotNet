import { Routes } from '@angular/router';
import { authGuard, guestOnlyGuard, roleGuard } from './core/auth/auth.guards';
import { AdminLayoutComponent } from './shared/layouts/admin-layout.component';
import { UserLayoutComponent } from './shared/layouts/user-layout.component';
import { ErrorPageComponent } from './shared/pages/error-page.component';

export const routes: Routes = [
  // Auth & Legal pages
  {
    path: 'login',
    canActivate: [guestOnlyGuard],
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestOnlyGuard],
    loadComponent: () => import('./features/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    canActivate: [guestOnlyGuard],
    loadComponent: () =>
      import('./features/auth/forgot-password.component').then((m) => m.ForgotPasswordComponent),
  },
  {
    path: 'terms',
    loadComponent: () => import('./features/auth/terms.component').then((m) => m.TermsComponent),
  },
  {
    path: 'policy',
    loadComponent: () => import('./features/auth/terms.component').then((m) => m.TermsComponent),
  },
  {
    path: 'support',
    loadComponent: () => import('./features/auth/terms.component').then((m) => m.TermsComponent),
  },

  // Customer Storefront & Account (UserLayout)
  {
    path: '',
    component: UserLayoutComponent,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/storefront/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'shop',
        loadComponent: () =>
          import('./features/storefront/shop.component').then((m) => m.ShopComponent),
      },
      {
        path: 'shop/:id',
        loadComponent: () =>
          import('./features/storefront/product-detail.component').then(
            (m) => m.ProductDetailComponent,
          ),
      },
      {
        path: 'sale',
        loadComponent: () =>
          import('./features/storefront/sale.component').then((m) => m.SaleComponent),
      },
      {
        path: 'wishlist',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/wishlist/wishlist.component').then((m) => m.WishlistComponent),
      },
      {
        path: 'cart',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/cart/cart.component').then((m) => m.CartComponent),
      },
      {
        path: 'checkout',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/checkout/checkout.component').then((m) => m.CheckoutComponent),
      },
      {
        path: 'checkout/payment/:id',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/checkout/payment-gateway.component').then(
            (m) => m.PaymentGatewayComponent,
          ),
      },
      {
        path: 'orders',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/orders/orders.component').then((m) => m.OrdersComponent),
      },
      {
        path: 'orders/:id',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/orders/order-detail.component').then((m) => m.OrderDetailComponent),
      },
      {
        path: 'account',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/account/account.component').then((m) => m.AccountComponent),
      },
      {
        path: 'account/security',
        canActivate: [authGuard],
        loadComponent: () =>
          import('./features/account/security.component').then((m) => m.SecurityComponent),
      },
    ],
  },

  // Admin & Staff Portal (AdminLayout)
  {
    path: 'admin',
    component: AdminLayoutComponent,
    canActivate: [roleGuard(['ADMIN', 'STAFF'])],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/admin/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
      },
      {
        path: 'categories',
        loadComponent: () =>
          import('./features/admin/admin-categories.component').then((m) => m.AdminCategoriesComponent),
      },
      {
        path: 'products',
        loadComponent: () =>
          import('./features/admin/admin-products.component').then((m) => m.AdminProductsComponent),
      },
      {
        path: 'products/new',
        loadComponent: () =>
          import('./features/admin/admin-product-form.component').then((m) => m.AdminProductFormComponent),
      },
      {
        path: 'products/edit/:id',
        loadComponent: () =>
          import('./features/admin/admin-product-form.component').then((m) => m.AdminProductFormComponent),
      },
      {
        path: 'inventory',
        loadComponent: () =>
          import('./features/admin/admin-inventory.component').then((m) => m.AdminInventoryComponent),
      },
      {
        path: 'orders',
        loadComponent: () =>
          import('./features/admin/admin-orders.component').then((m) => m.AdminOrdersComponent),
      },
      {
        path: 'orders/:id',
        loadComponent: () =>
          import('./features/admin/admin-order-detail.component').then((m) => m.AdminOrderDetailComponent),
      },
      {
        path: 'statistics',
        loadComponent: () =>
          import('./features/admin/admin-statistics.component').then((m) => m.AdminStatisticsComponent),
      },
      {
        path: 'coupons',
        loadComponent: () =>
          import('./features/admin/admin-coupons.component').then((m) => m.AdminCouponsComponent),
      },
      {
        path: 'users',
        canActivate: [roleGuard(['ADMIN'])],
        loadComponent: () =>
          import('./features/admin/admin-users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./features/admin/admin-settings.component').then((m) => m.AdminSettingsComponent),
      },
      {
        path: 'account',
        loadComponent: () =>
          import('./features/admin/admin-account.component').then((m) => m.AdminAccountComponent),
      },
    ],
  },

  // Error pages
  { path: '403', component: ErrorPageComponent, data: { code: '403' } },
  { path: '500', component: ErrorPageComponent, data: { code: '500' } },
  { path: '404', component: ErrorPageComponent, data: { code: '404' } },
  { path: '**', component: ErrorPageComponent, data: { code: '404' } },
];
