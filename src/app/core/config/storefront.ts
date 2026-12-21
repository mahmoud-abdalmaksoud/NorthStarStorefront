import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

export const API_ORIGIN = new InjectionToken<string>('API_ORIGIN', {
  factory: () => inject(DOCUMENT).location?.origin ?? '',
});
export const STOREFRONT = {
  name: 'NorthStar',
  currency: 'EGP' as string | null,
  locale: 'en-EG',
  siteOrigin: '' as string,
  support: [] as readonly { label: string; url: string }[],
  policies: [] as readonly { label: string; url: string }[],
  social: [] as readonly { label: string; url: string }[],
};
