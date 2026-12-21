import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

const TRUSTED_STRIPE_CHECKOUT_HOST = 'checkout.stripe.com';

export function isTrustedStripeCheckoutUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === TRUSTED_STRIPE_CHECKOUT_HOST &&
      !parsed.username &&
      !parsed.password &&
      (parsed.port === '' || parsed.port === '443') &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class ExternalRedirectService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);

  redirectToStripeCheckout(url: string | null | undefined): boolean {
    if (!isTrustedStripeCheckoutUrl(url)) return false;
    if (!isPlatformBrowser(this.platformId)) return false;
    const view = this.document.defaultView;
    if (!view) return false;
    view.location.assign(url);
    return true;
  }
}
