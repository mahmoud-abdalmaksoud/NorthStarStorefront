import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { API_ORIGIN } from '../config/storefront';

export const PROTECTED = new HttpContextToken(() => false);
export const protectedRequest = () => new HttpContext().set(PROTECTED, true);

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly origin = inject(API_ORIGIN);
  readonly base = this.origin + '/api';

  get<T>(path: string, params?: HttpParams, auth = false) {
    return this.http.get<T>(this.base + path, {
      params,
      timeout: 10000,
      context: auth ? protectedRequest() : undefined,
      transferCache: !auth,
    });
  }

  write<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: object, auth = false, headers?: Record<string, string>) {
    return this.http.request<T>(method, this.base + path, {
      body,
      headers,
      timeout: 10000,
      context: auth ? protectedRequest() : undefined,
      transferCache: false,
    });
  }
}

export interface ShopError {
  status: number;
  code: string | null;
  message: string;
  fields: Record<string, string[]>;
}
interface ApiIssue {
  code: string;
  message: string;
  field?: string | null;
}

const messages: Record<number, string> = {
  0: 'The connection was interrupted. Please try again.',
  400: 'Check the information you entered and try again.',
  401: 'Please sign in and try again.',
  403: 'Your account cannot access this action.',
  404: 'We couldn’t find what you requested.',
  409: 'This item changed. Check its current details and try again.',
  422: 'Check the information you entered and try again.',
  429: 'Too many requests right now. Please wait a moment and try again.',
};
const actionableCodes = new Set([
  'cart.variant_required', 'cart.variant_conflict', 'cart.product_unavailable',
  'cart.quantity_unavailable', 'cart.concurrency', 'wishlist.capacity_reached',
  'orders.empty_cart', 'orders.product_unavailable', 'orders.insufficient_stock',
  'orders.invalid_shipping_method', 'orders.invalid_coupon', 'orders.coupon_expired',
  'orders.coupon_minimum_not_met', 'orders.price_changed', 'orders.idempotency_key_mismatch',
  'orders.checkout_in_progress', 'orders.invalid_status_transition',
  'orders.payment_initiation_failed', 'orders.concurrent_modification',
  'orders.invalid_payment_method',
  'payments.order_not_payable', 'payments.invalid_status_transition',
  'payments.gateway_unavailable', 'payments.gateway_error',
  'payments.concurrent_modification', 'payments.cod_stripe_not_allowed',
]);

function isIssue(value: unknown): value is ApiIssue {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<ApiIssue>;
  return typeof item.code === 'string' && typeof item.message === 'string' &&
    (item.field == null || typeof item.field === 'string');
}

export function shopError(error: unknown): ShopError {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  const body: unknown = error instanceof HttpErrorResponse ? error.error : null;
  const raw = body && typeof body === 'object' && 'errors' in body ? body.errors : null;
  const issues = Array.isArray(raw) ? raw.filter(isIssue) : [];
  const fields: Record<string, string[]> = Object.create(null);
  for (const issue of issues) {
    if (issue.field && status === 400 && issue.code !== 'http.binding') {
      (fields[issue.field] ??= []).push(issue.message);
    }
  }
  const actionable = (status === 400 || status === 409 || status === 503) &&
    issues.find(issue => actionableCodes.has(issue.code));
  return {
    status,
    code: actionable ? actionable.code : (issues[0]?.code ?? null),
    fields,
    message: (actionable && actionable.message) || messages[status] ||
      'The shop is temporarily unavailable. Please try again.',
  };
}
