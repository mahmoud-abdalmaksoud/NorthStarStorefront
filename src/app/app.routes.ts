import { Routes } from '@angular/router';
import { customerGuard } from './core/auth/customer-guard';

export const routes: Routes = [
  {
    path: '', title: 'Everyday apparel',
    data: { path: '/', description: 'Explore NorthStar clothing by category and discover featured everyday styles.' },
    loadComponent: () => import('./features/home/home').then(m => m.Home),
  },
  { path: 'shop', title: 'Shop', loadComponent: () => import('./features/catalog/catalog-page').then(m => m.CatalogPage) },
  { path: 'products/:id', title: 'Product', loadComponent: () => import('./features/product/product-page').then(m => m.ProductPage) },
  { path: 'sign-in', title: 'Sign in', data: { private: true }, loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage) },
  { path: 'register', title: 'Create an account', data: { private: true, register: true }, loadComponent: () => import('./features/auth/auth-page').then(m => m.AuthPage) },
  { path: 'forgot-password', title: 'Forgot password', data: { private: true }, loadComponent: () => import('./features/auth/forgot-password-page').then(m => m.ForgotPasswordPage) },
  { path: 'reset-password', title: 'Reset password', data: { private: true }, loadComponent: () => import('./features/auth/reset-password-page').then(m => m.ResetPasswordPage) },
  { path: 'account', title: 'Your account', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/auth/account').then(m => m.Account) },
  { path: 'cart', title: 'Shopping bag', data: { private: true }, loadComponent: () => import('./features/cart/cart-page').then(m => m.CartPage) },
  { path: 'checkout', title: 'Checkout', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/checkout/checkout-page').then(m => m.CheckoutPage) },
  { path: 'checkout/success', title: 'Payment confirmation', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/checkout/checkout-success-page').then(m => m.CheckoutSuccessPage) },
  { path: 'checkout/cancel', title: 'Payment cancelled', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/checkout/checkout-cancel-page').then(m => m.CheckoutCancelPage) },
  { path: 'orders', title: 'Order history', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/orders/orders-page').then(m => m.OrdersPage) },
  { path: 'orders/:orderId', title: 'Order details', canActivate: [customerGuard], data: { private: true }, loadComponent: () => import('./features/orders/order-detail-page').then(m => m.OrderDetailPage) },
  { path: 'wishlist', title: 'Saved items', data: { private: true }, loadComponent: () => import('./features/wishlist/wishlist-page').then(m => m.WishlistPage) },
  { path: '**', title: 'Page not found', data: { private: true }, loadComponent: () => import('./shared/not-found').then(m => m.NotFound) },
];
