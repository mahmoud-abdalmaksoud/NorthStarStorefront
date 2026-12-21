import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shopError } from '../../core/api/http';
import {
  CheckoutSummary,
  OrderDetails,
  OrdersApi,
  normalizeOrderStatus,
  normalizePaymentStatus,
} from '../../core/api/orders';
import { bearerInterceptor } from '../../core/auth/bearer';
import { returnTarget } from '../../core/auth/customer-guard';
import { Session } from '../../core/auth/session';
import { API_ORIGIN } from '../../core/config/storefront';
import { ExternalRedirectService } from '../../core/navigation/external-redirect';
import { CheckoutPage } from '../checkout/checkout-page';
import { OrderDetailPage } from './order-detail-page';
import { buildOrderTimeline } from './order-status-badge';

const orderId = '22222222-2222-4222-8222-222222222222';
const productId = '11111111-1111-4111-8111-111111111111';

const sampleSummary = (overrides: Partial<CheckoutSummary> = {}): CheckoutSummary => ({
  items: [
    {
      productId,
      productVariantId: null,
      productName: 'Wool Trench Coat',
      productSku: 'COAT-01',
      variantSku: null,
      size: 'M',
      color: 'Forest',
      imageUrl: null,
      quantity: 2,
      unitPrice: 80,
      cartUnitPrice: 75,
      lineTotal: 160,
      availableQuantity: 5,
      isAvailable: true,
      priceChanged: true,
      availabilityIssue: null,
    },
  ],
  shippingMethodCode: 'standard',
  shippingMethodName: 'Standard Shipping',
  appliedCouponCode: null,
  subtotal: 160,
  discountAmount: 0,
  shippingCost: 0,
  taxAmount: 12.8,
  totalAmount: 172.8,
  currency: 'USD',
  canPlaceOrder: true,
  hasPriceChanges: true,
  availableShippingMethods: [
    { code: 'standard', displayName: 'Standard Shipping', cost: 0, isFree: true },
    { code: 'express', displayName: 'Express Shipping', cost: 24.99, isFree: false },
  ],
  ...overrides,
});

const sampleOrder = (overrides: Partial<OrderDetails> = {}): OrderDetails => ({
  id: orderId,
  orderNumber: 'NS-20261129-ABCDEF12',
  customerId: 'customer-1',
  status: 1, // PendingPayment numeric enum from ASP.NET Core
  paymentStatus: 1, // Pending
  shippingAddress: {
    recipientName: 'Jane Doe',
    line1: '123 Nile St',
    line2: null,
    city: 'Cairo',
    stateOrProvince: null,
    postalCode: '11511',
    country: 'Egypt',
    phone: null,
  },
  billingAddress: null,
  shippingMethodCode: 'standard',
  shippingMethodName: 'Standard Shipping',
  couponCode: null,
  subtotal: 160,
  discountAmount: 0,
  shippingCost: 0,
  taxAmount: 12.8,
  totalAmount: 172.8,
  currency: 'USD',
  reservationId: '33333333-3333-4333-8333-333333333333',
  reservationExpiresAt: '2026-11-29T12:15:00Z',
  paymentProvider: 'simulated',
  paymentIntentId: 'pi_sim_1234',
  paymentFailureReason: null,
  cancellationReason: null,
  refundReason: null,
  shippingCarrier: null,
  shippingTrackingNumber: null,
  createdAt: '2026-11-29T12:00:00Z',
  updatedAt: null,
  paidAt: null,
  processingStartedAt: null,
  shippedAt: null,
  deliveredAt: null,
  cancelledAt: null,
  refundedAt: null,
  items: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      productId,
      productVariantId: null,
      productName: 'Wool Trench Coat',
      productSku: 'COAT-01',
      variantSku: null,
      effectiveSku: 'COAT-01',
      size: 'M',
      color: 'Forest',
      imageUrl: null,
      unitPrice: 80,
      quantity: 2,
      lineTotal: 160,
      currency: 'USD',
    },
  ],
  ...overrides,
});

describe('checkout and orders storefront integration', () => {
  let http: HttpTestingController;
  let session: Session;
  let routeParams$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let redirectMock: { redirectToStripeCheckout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    routeParams$ = new BehaviorSubject(convertToParamMap({ orderId }));
    redirectMock = { redirectToStripeCheckout: vi.fn(() => true) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([bearerInterceptor])),
        provideHttpClientTesting(),
        { provide: API_ORIGIN, useValue: '' },
        { provide: ExternalRedirectService, useValue: redirectMock },
        { provide: ActivatedRoute, useValue: { paramMap: routeParams$.asObservable() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  });

  afterEach(() => http.verify());

  async function signIn() {
    const login = session.signIn({ email: 'shopper@example.test', password: 'fixture' });
    http.expectOne('/api/auth/login').flush({
      accessToken: 'tok-1',
      accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      refreshToken: 'ref-1',
      refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    await login;
  }

  it('normalizes numeric and string enums, builds lifecycle timelines, and validates return URLs', () => {
    expect(normalizeOrderStatus(1)).toBe('PendingPayment');
    expect(normalizeOrderStatus(5)).toBe('Delivered');
    expect(normalizeOrderStatus('Shipped')).toBe('Shipped');
    expect(normalizeOrderStatus('pendingPayment')).toBe('PendingPayment');
    expect(normalizeOrderStatus('paymentFailed')).toBe('PaymentFailed');
    expect(normalizeOrderStatus('paid')).toBe('Paid');
    expect(normalizePaymentStatus(3)).toBe('Captured');
    expect(normalizePaymentStatus('Refunded')).toBe('Refunded');
    expect(normalizePaymentStatus('pending')).toBe('Pending');
    expect(normalizePaymentStatus('captured')).toBe('Captured');

    const steps = buildOrderTimeline('Shipped');
    expect(steps).toHaveLength(5);
    expect(steps.filter(s => s.reached).map(s => s.key)).toEqual(['PendingPayment', 'Paid', 'Processing', 'Shipped']);
    expect(buildOrderTimeline('Cancelled')).toEqual([]);

    expect(returnTarget('/checkout')).toBe('/checkout');
    expect(returnTarget('/orders')).toBe('/orders');
    expect(returnTarget('/orders/' + orderId)).toBe('/orders/' + orderId);
    expect(returnTarget('//evil.test/checkout')).toBe('/account');
  });

  it('maps actionable orders errors including 503 payment initiation failure', () => {
    const priceErr = shopError(new HttpErrorResponse({
      status: 409,
      error: { errors: [{ code: 'orders.price_changed', message: 'Order pricing has changed.' }] },
    }));
    expect(priceErr.code).toBe('orders.price_changed');
    expect(priceErr.message).toContain('pricing has changed');

    const payErr = shopError(new HttpErrorResponse({
      status: 503,
      error: { errors: [{ code: 'orders.payment_initiation_failed', message: 'Unable to initiate payment.' }] },
    }));
    expect(payErr.code).toBe('orders.payment_initiation_failed');
    expect(payErr.message).toContain('Unable to initiate payment');
  });

  it('sends protected OrdersApi requests with Idempotency-Key header on placeOrder', async () => {
    await signIn();
    const api = TestBed.inject(OrdersApi);

    const reqPromise = firstValueFrom(api.placeOrder({
      shippingAddress: sampleOrder().shippingAddress,
      billingAddress: null,
      shippingMethodCode: 'standard',
      couponCode: 'WELCOME10',
      expectedTotal: 172.8,
    }, 'idem-key-001'));

    const req = http.expectOne('/api/checkout/place-order');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok-1');
    expect(req.request.headers.get('Idempotency-Key')).toBe('idem-key-001');
    req.flush({
      order: sampleOrder(),
      payment: { provider: 'simulated', paymentIntentId: 'pi_sim_1234', clientSecret: 'sec', status: 'requires_payment_method' },
    });

    const result = await reqPromise;
    expect(result.order.orderNumber).toBe('NS-20261129-ABCDEF12');
  });

  it('CheckoutPage loads summary, reuses Idempotency-Key on retry after 503, and navigates on success', async () => {
    await signIn();
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CheckoutPage);
    fixture.detectChanges();

    // CartStore initial read + CheckoutSummary initial read
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/checkout/summary').flush(sampleSummary());
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('Wool Trench Coat');
    expect(view.textContent).toContain('One or more prices updated');

    // Fill required shipping fields
    const setVal = (id: string, value: string) => {
      const input = view.querySelector<HTMLInputElement>('#' + id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    setVal('ship-name', 'Jane Doe');
    setVal('ship-line1', '123 Nile St');
    setVal('ship-city', 'Cairo');
    setVal('ship-postal', '11511');
    setVal('ship-country', 'Egypt');
    fixture.detectChanges();

    // First submit: validate succeeds, place-order fails with 503
    const formEl = view.querySelector('form')!;
    formEl.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await Promise.resolve();

    http.expectOne('/api/checkout/validate').flush({ isValid: true, summary: sampleSummary() });
    await Promise.resolve();
    const firstPlace = http.expectOne('/api/checkout/place-order');
    const firstKey = firstPlace.request.headers.get('Idempotency-Key');
    expect(firstKey).toBeTruthy();
    firstPlace.flush(
      { errors: [{ code: 'orders.payment_initiation_failed', message: 'Provider temporarily unavailable.' }] },
      { status: 503, statusText: 'Service Unavailable' },
    );
    await fixture.whenStable();
    fixture.detectChanges();
    expect(view.textContent).toContain('Provider temporarily unavailable.');

    // Retry submit with unchanged payload: MUST reuse the exact same Idempotency-Key
    formEl.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await Promise.resolve();

    http.expectOne('/api/checkout/validate').flush({ isValid: true, summary: sampleSummary() });
    await Promise.resolve();
    const retryPlace = http.expectOne('/api/checkout/place-order');
    expect(retryPlace.request.headers.get('Idempotency-Key')).toBe(firstKey);
    retryPlace.flush({
      order: sampleOrder(),
      payment: { provider: 'simulated', paymentIntentId: 'pi_sim_1234', clientSecret: 'sec', status: 'requires_payment_method' },
    });
    await Promise.resolve();
    // Cart refresh triggered after order placed
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await fixture.whenStable();

    expect(navSpy).toHaveBeenCalledWith(['/orders', orderId], expect.objectContaining({ replaceUrl: true }));
  });

  it('OrderDetailPage renders historical order details and supports cancelling PendingPayment orders', async () => {
    await signIn();
    routeParams$.next(convertToParamMap({ orderId }));

    const fixture = TestBed.createComponent(OrderDetailPage);
    fixture.detectChanges();

    http.expectOne('/api/orders/' + orderId).flush(sampleOrder());
    http.expectOne('/api/payments/orders/' + orderId).flush({}, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('NS-20261129-ABCDEF12');
    expect(view.textContent).toContain('Pending payment');
    expect(view.textContent).toContain('Wool Trench Coat');

    // Open cancel form
    const cancelBtn = Array.from(view.querySelectorAll('button')).find(b => b.textContent?.includes('Cancel order'))!;
    cancelBtn.click();
    fixture.detectChanges();

    const reasonInput = view.querySelector<HTMLInputElement>('#cancel-reason')!;
    reasonInput.value = 'Changed my mind';
    reasonInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const cancelForm = view.querySelector<HTMLFormElement>('.order-cancel-form')!;
    cancelForm.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await Promise.resolve();

    const cancelReq = http.expectOne('/api/orders/' + orderId + '/cancel');
    expect(cancelReq.request.body).toEqual({ reason: 'Changed my mind' });
    cancelReq.flush(sampleOrder({ status: 6, paymentStatus: 6, cancellationReason: 'Changed my mind' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(view.textContent).toContain('Cancelled');
    expect(view.textContent).toContain('Changed my mind');
  });

  it('OrderDetailPage shows Complete payment action for PendingPayment orders and redirects to Stripe', async () => {
    await signIn();
    routeParams$.next(convertToParamMap({ orderId }));

    const fixture = TestBed.createComponent(OrderDetailPage);
    fixture.detectChanges();

    http.expectOne('/api/orders/' + orderId).flush(sampleOrder({ paymentProvider: 'stripe' }));
    http.expectOne('/api/payments/orders/' + orderId).flush({
      id: '55555555-5555-4555-8555-555555555555',
      orderId,
      orderNumber: 'NS-20261129-ABCDEF12',
      customerId: 'customer-1',
      provider: 'stripe',
      status: 1,
      amount: 172.8,
      currency: 'USD',
      sessionId: 'cs_test_pending',
      paymentIntentId: null,
      refundId: null,
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_pending',
      failureCode: 'card_declined',
      failureReason: 'Your card was declined.',
      failureCount: 1,
      createdAt: '2026-11-29T12:00:00Z',
      expiresAt: '2026-11-29T12:30:00Z',
      completedAt: null,
      failedAt: null,
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('Your card was declined.');

    const payBtn = Array.from(view.querySelectorAll('button')).find(b => b.textContent?.includes('Complete payment'))!;
    expect(payBtn).toBeTruthy();
    payBtn.click();
    await Promise.resolve();

    const sessionReq = http.expectOne('/api/payments/orders/' + orderId + '/checkout-session');
    expect(sessionReq.request.method).toBe('POST');
    sessionReq.flush({
      paymentId: '55555555-5555-4555-8555-555555555555',
      orderId,
      provider: 'stripe',
      paymentReference: 'cs_test_pending',
      sessionId: 'cs_test_pending',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_pending',
      paymentIntentId: null,
      status: 'pending',
      amount: 172.8,
      currency: 'USD',
      expiresAtUtc: '2026-11-29T12:30:00Z',
    });
    await fixture.whenStable();
    expect(redirectMock.redirectToStripeCheckout).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_pending');
  });
});
