import { HTTP_TRANSFER_CACHE_ORIGIN_MAP } from '@angular/common/http';
import { ApplicationConfig, CSP_NONCE, REQUEST, REQUEST_CONTEXT, inject, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, RenderMode, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { API_ORIGIN } from './core/config/storefront';

const privateHeaders = { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' };
const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes([
      { path: '', renderMode: RenderMode.Server },
      { path: 'shop', renderMode: RenderMode.Server },
      { path: 'products/:id', renderMode: RenderMode.Server },
      { path: 'account', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'cart', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'checkout', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'checkout/success', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'checkout/cancel', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'orders', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'orders/:orderId', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'wishlist', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'sign-in', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'register', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'forgot-password', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: 'reset-password', renderMode: RenderMode.Client, headers: privateHeaders },
      { path: '**', renderMode: RenderMode.Server, status: 404 },
    ])),
    {
      provide: CSP_NONCE,
      useFactory: () => (inject(REQUEST_CONTEXT, { optional: true }) as { nonce?: string } | null)?.nonce ?? null,
    },
    { provide: API_ORIGIN, useFactory: () => new URL(process.env['NORTHSTAR_API_ORIGIN'] || 'http://127.0.0.1:5212').origin },
    {
      provide: HTTP_TRANSFER_CACHE_ORIGIN_MAP,
      useFactory: () => {
        const request = inject(REQUEST);
        return request ? { [inject(API_ORIGIN)]: new URL(request.url).origin } : {};
      },
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
