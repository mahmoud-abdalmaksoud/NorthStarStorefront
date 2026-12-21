import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bearerInterceptor } from '../auth/bearer';
import { returnTarget } from '../auth/customer-guard';
import { Session } from '../auth/session';
import { API_ORIGIN } from '../config/storefront';
import { ExternalRedirectService, isTrustedStripeCheckoutUrl } from '../navigation/external-redirect';
import { shopError } from './http';
import {
  PAYMENT_LIFECYCLE_LABELS,
  PaymentsApi,
  normalizePaymentLifecycleStatus,
} from './payments';

const orderId = '22222222-2222-4222-8222-222222222222';
const paymentId = '55555555-5555-4555-8555-555555555555';

describe('PaymentsApi, ExternalRedirectService, and Stripe contracts', () => {
  let http: HttpTestingController;
  let session: Session;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([bearerInterceptor])),
        provideHttpClientTesting(),
        { provide: API_ORIGIN, useValue: '' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  });

  afterEach(() => http.verify());

  async function signIn() {
    const login = session.signIn({ email: 'shopper@example.test', password: 'fixture' });
    http.expectOne('/api/auth/login').flush({
      accessToken: 'tok-pay',
      accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      refreshToken: 'ref-pay',
      refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    await login;
  }

  it('sends authenticated PaymentsApi requests without client-supplied amounts', async () => {
    await signIn();
    const api = TestBed.inject(PaymentsApi);

    const createPromise = firstValueFrom(api.createCheckoutSession(orderId, 'idem-resume-1'));
    const createReq = http.expectOne('/api/payments/orders/' + orderId + '/checkout-session');
    expect(createReq.request.method).toBe('POST');
    expect(createReq.request.headers.get('Authorization')).toBe('Bearer tok-pay');
    expect(createReq.request.headers.get('Idempotency-Key')).toBe('idem-resume-1');
    expect(createReq.request.body).toBeNull();
    createReq.flush({
      paymentId,
      orderId,
      provider: 'stripe',
      paymentReference: 'cs_test_123',
      sessionId: 'cs_test_123',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
      paymentIntentId: null,
      status: 'pending',
      amount: 155.52,
      currency: 'USD',
      expiresAtUtc: '2026-12-02T18:30:00Z',
    });
    const initiated = await createPromise;
    expect(initiated.sessionId).toBe('cs_test_123');
    expect(initiated.checkoutUrl).toBe('https://checkout.stripe.com/c/pay/cs_test_123');

    const statusPromise = firstValueFrom(api.sessionStatus(' cs_test_123 '));
    const statusReq = http.expectOne('/api/payments/sessions/cs_test_123');
    expect(statusReq.request.method).toBe('GET');
    expect(statusReq.request.headers.get('Authorization')).toBe('Bearer tok-pay');
    statusReq.flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-ABCD',
      sessionId: 'cs_test_123',
      status: 3,
      isConfirmedByWebhook: true,
      amount: 155.52,
      currency: 'USD',
      completedAt: '2026-12-02T18:05:00Z',
    });
    const sessionStatus = await statusPromise;
    expect(normalizePaymentLifecycleStatus(sessionStatus.status)).toBe('Succeeded');
    expect(sessionStatus.isConfirmedByWebhook).toBe(true);

    const recordPromise = firstValueFrom(api.orderPayment(orderId));
    const recordReq = http.expectOne('/api/payments/orders/' + orderId);
    expect(recordReq.request.method).toBe('GET');
    expect(recordReq.request.headers.get('Authorization')).toBe('Bearer tok-pay');
    recordReq.flush({
      id: paymentId,
      orderId,
      orderNumber: 'NS-20261202-ABCD',
      customerId: 'customer-1',
      provider: 'stripe',
      status: 1,
      amount: 155.52,
      currency: 'USD',
      sessionId: 'cs_test_123',
      paymentIntentId: null,
      refundId: null,
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
      failureCode: null,
      failureReason: null,
      failureCount: 0,
      createdAt: '2026-12-02T18:00:00Z',
      expiresAt: '2026-12-02T18:30:00Z',
      completedAt: null,
      failedAt: null,
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
    });
    const record = await recordPromise;
    expect(normalizePaymentLifecycleStatus(record.status)).toBe('Pending');
    expect(PAYMENT_LIFECYCLE_LABELS[normalizePaymentLifecycleStatus(record.status)]).toBe('Awaiting payment');
  });

  it('normalizes both numeric and string payment statuses and maps payments ProblemDetails errors', () => {
    expect(normalizePaymentLifecycleStatus(1)).toBe('Pending');
    expect(normalizePaymentLifecycleStatus(2)).toBe('Processing');
    expect(normalizePaymentLifecycleStatus(3)).toBe('Succeeded');
    expect(normalizePaymentLifecycleStatus(4)).toBe('Failed');
    expect(normalizePaymentLifecycleStatus(5)).toBe('Expired');
    expect(normalizePaymentLifecycleStatus(6)).toBe('Cancelled');
    expect(normalizePaymentLifecycleStatus(7)).toBe('Refunded');
    expect(normalizePaymentLifecycleStatus('Processing')).toBe('Processing');
    expect(normalizePaymentLifecycleStatus('pending')).toBe('Pending');
    expect(normalizePaymentLifecycleStatus('processing')).toBe('Processing');
    expect(normalizePaymentLifecycleStatus('succeeded')).toBe('Succeeded');
    expect(normalizePaymentLifecycleStatus('failed')).toBe('Failed');
    expect(normalizePaymentLifecycleStatus('expired')).toBe('Expired');
    expect(normalizePaymentLifecycleStatus('cancelled')).toBe('Cancelled');
    expect(normalizePaymentLifecycleStatus('refunded')).toBe('Refunded');
    expect(PAYMENT_LIFECYCLE_LABELS[normalizePaymentLifecycleStatus('pending')]).toBe('Awaiting payment');

    const notPayable = shopError(new HttpErrorResponse({
      status: 409,
      error: { errors: [{ code: 'payments.order_not_payable', message: 'The order is not in a payable state.' }] },
    }));
    expect(notPayable.code).toBe('payments.order_not_payable');
    expect(notPayable.message).toContain('not in a payable state');

    const unavailable = shopError(new HttpErrorResponse({
      status: 503,
      error: { errors: [{ code: 'payments.gateway_unavailable', message: 'Unable to communicate with the payment provider.' }] },
    }));
    expect(unavailable.code).toBe('payments.gateway_unavailable');
    expect(unavailable.message).toContain('payment provider');
  });

  it('preserves Stripe return routes with query params in returnTarget while blocking open redirects', () => {
    expect(returnTarget('/checkout/success?session_id=cs_test_123&order_id=' + orderId))
      .toBe('/checkout/success?session_id=cs_test_123&order_id=' + orderId);
    expect(returnTarget('/checkout/cancel?order_id=' + orderId))
      .toBe('/checkout/cancel?order_id=' + orderId);
    expect(returnTarget('/checkout/other')).toBe('/account');
    expect(returnTarget('https://checkout.stripe.com/c/pay/cs_test_123')).toBe('/account');
  });

  it('validates trusted Stripe Checkout URLs strictly', () => {
    expect(isTrustedStripeCheckoutUrl('https://checkout.stripe.com/c/pay/cs_test_abc123')).toBe(true);
    expect(isTrustedStripeCheckoutUrl('https://checkout.stripe.com/pay/cs_test_abc123#fidkdWx')).toBe(true);
    expect(isTrustedStripeCheckoutUrl('http://checkout.stripe.com/c/pay/cs_test_abc123')).toBe(false);
    expect(isTrustedStripeCheckoutUrl('https://checkout.stripe.com.evil.test/c/pay/cs_test_abc123')).toBe(false);
    expect(isTrustedStripeCheckoutUrl('https://user:pass@checkout.stripe.com/c/pay/cs_test_abc123')).toBe(false);
    expect(isTrustedStripeCheckoutUrl('https://checkout.stripe.com/')).toBe(false);
    expect(isTrustedStripeCheckoutUrl('javascript:alert(1)')).toBe(false);
    expect(isTrustedStripeCheckoutUrl('/checkout/success')).toBe(false);
    expect(isTrustedStripeCheckoutUrl(null)).toBe(false);
  });

  it('redirects only in browser environments and no-ops safely during SSR', () => {
    const assign = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'browser' },
        { provide: DOCUMENT, useValue: { defaultView: { location: { assign } } } },
      ],
    });
    const browserRedirect = TestBed.inject(ExternalRedirectService);
    expect(browserRedirect.redirectToStripeCheckout('https://evil.test/phish')).toBe(false);
    expect(assign).not.toHaveBeenCalled();

    expect(browserRedirect.redirectToStripeCheckout('https://checkout.stripe.com/c/pay/cs_test_1')).toBe(true);
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_1');

    const ssrAssign = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: DOCUMENT, useValue: { defaultView: { location: { assign: ssrAssign } } } },
      ],
    });
    const ssrRedirect = TestBed.inject(ExternalRedirectService);
    expect(ssrRedirect.redirectToStripeCheckout('https://checkout.stripe.com/c/pay/cs_test_1')).toBe(false);
    expect(ssrAssign).not.toHaveBeenCalled();
  });
});
