import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

export const customerGuard: CanActivateFn = async (_route, state) => {
  const session = inject(Session);
  const router = inject(Router);
  if (session.active() || await session.restore()) return true;
  return router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } });
};

export function returnTarget(value: string | null) {
  if (!value || /[\\\u0000-\u001f]/.test(value)) return '/account';
  const path = value.split(/[?#]/, 1)[0];
  return /^\/(?:shop|cart|wishlist|account|checkout(?:\/(?:success|cancel))?|orders(?:\/[\da-f-]{36})?|products\/[\da-f-]{36})?$/i.test(path) ? value : '/account';
}
