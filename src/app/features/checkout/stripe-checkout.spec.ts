import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckoutSummary, OrderDetails } from '../../core/api/orders';
import { bearerInterceptor } from '../../core/auth/bearer';
import { Session } from '../../core/auth/session';
import { API_ORIGIN } from '../../core/config/storefront';
import { ExternalRedirectService } from '../../core/navigation/external-redirect';
import { CheckoutCancelPage } from './checkout-cancel-page';
import { CheckoutPage } from './checkout-page';
import { CheckoutSuccessPage, PAYMENT_POLL_CONFIG } from './checkout-success-page';

const orderId = '22222222-2222-4222-8222-222222222222';
const productId = '11111111-1111-4111-8111-111111111111';
const paymentId = '55555555-5555-4555-8555-555555555555';

const sampleSummary = (): CheckoutSummary => ({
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
      quantity: 1,
      unitPrice: 120,
      cartUnitPrice: 120,
      lineTotal: 120,
      availableQuantity: 5,
      isAvailable: true,
      priceChanged: false,
      availabilityIssue: null,
    },
  ],
  shippingMethodCode: 'standard',
  shippingMethodName: 'Standard Shipping',
  appliedCouponCode: null,
  subtotal: 120,
  discountAmount: 0,
  shippingCost: 0,
  taxAmount: 9.6,
  totalAmount: 129.6,
  currency: 'USD',
  canPlaceOrder: true,
  hasPriceChanges: false,
  availableShippingMethods: [
    { code: 'standard', displayName: 'Standard Shipping', cost: 0, isFree: true },
  ],
});

const sampleOrder = (overrides: Partial<OrderDetails> = {}): OrderDetails => ({
  id: orderId,
  orderNumber: 'NS-20261202-STRIPE01',
  customerId: 'customer-1',
  status: 1,
  paymentStatus: 1,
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
  subtotal: 120,
  discountAmount: 0,
  shippingCost: 0,
  taxAmount: 9.6,
  totalAmount: 129.6,
  currency: 'USD',
  reservationId: '33333333-3333-4333-8333-333333333333',
  reservationExpiresAt: '2026-12-02T18:15:00Z',
  paymentProvider: 'stripe',
  paymentIntentId: 'cs_test_123',
  paymentFailureReason: null,
  cancellationReason: null,
  refundReason: null,
  shippingCarrier: null,
  shippingTrackingNumber: null,
  createdAt: '2026-12-02T18:00:00Z',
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
      unitPrice: 120,
      quantity: 1,
      lineTotal: 120,
      currency: 'USD',
    },
  ],
  ...overrides,
});

describe('Stripe Hosted Checkout frontend flows', () => {
  let http: HttpTestingController;
  let session: Session;
  let redirectMock: { redirectToStripeCheckout: ReturnType<typeof vi.fn> };

  function configure(queryParams: Record<string, string> = {}, pollConfig = { intervalMs: 10, maxAttempts: 3 }) {
    redirectMock = { redirectToStripeCheckout: vi.fn(() => true) };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([bearerInterceptor])),
        provideHttpClientTesting(),
        { provide: API_ORIGIN, useValue: '' },
        { provide: ExternalRedirectService, useValue: redirectMock },
        { provide: PAYMENT_POLL_CONFIG, useValue: pollConfig },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  }

  async function signIn() {
    const login = session.signIn({ email: 'shopper@example.test', password: 'fixture' });
    http.expectOne('/api/auth/login').flush({
      accessToken: 'tok-stripe',
      accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      refreshToken: 'ref-stripe',
      refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    await login;
  }

  beforeEach(() => configure());
  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  function fillShippingAndSubmit(view: HTMLElement) {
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
    view.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
  }

  it('CheckoutPage redirects to a trusted Stripe checkoutUrl and shows redirecting state', async () => {
    await signIn();
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CheckoutPage);
    fixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/checkout/summary').flush(sampleSummary());
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    fillShippingAndSubmit(view);
    await Promise.resolve();

    http.expectOne('/api/checkout/validate').flush({ isValid: true, summary: sampleSummary() });
    await Promise.resolve();
    http.expectOne('/api/checkout/place-order').flush({
      order: sampleOrder(),
      payment: {
        provider: 'stripe',
        paymentIntentId: 'cs_test_redirect_1',
        clientSecret: null,
        status: 'pending',
        checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_redirect_1',
        sessionId: 'cs_test_redirect_1',
        expiresAtUtc: '2026-12-02T18:30:00Z',
      },
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectMock.redirectToStripeCheckout).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_redirect_1');
    expect(navSpy).not.toHaveBeenCalled();
    expect(view.textContent).toContain('Redirecting to secure Stripe Checkout');
    expect(view.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  });

  it('CheckoutPage blocks untrusted checkoutUrl and exposes an order recovery link', async () => {
    await signIn();
    const fixture = TestBed.createComponent(CheckoutPage);
    fixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/checkout/summary').flush(sampleSummary());
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    fillShippingAndSubmit(view);
    await Promise.resolve();

    http.expectOne('/api/checkout/validate').flush({ isValid: true, summary: sampleSummary() });
    await Promise.resolve();
    http.expectOne('/api/checkout/place-order').flush({
      order: sampleOrder(),
      payment: {
        provider: 'stripe',
        paymentIntentId: 'cs_evil',
        clientSecret: null,
        status: 'pending',
        checkoutUrl: 'https://evil.example/steal',
        sessionId: 'cs_evil',
      },
    });
    await Promise.resolve();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(redirectMock.redirectToStripeCheckout).not.toHaveBeenCalled();
    expect(view.textContent).toContain('could not verify the Stripe payment link');
    expect(view.querySelector('a[href="/orders/' + orderId + '"]')).not.toBeNull();
  });

  it('CheckoutSuccessPage starts confirming, polls Pending -> Succeeded, and refreshes cart', async () => {
    vi.useFakeTimers();
    configure({ session_id: 'cs_test_poll', order_id: orderId }, { intervalMs: 1000, maxAttempts: 4 });
    await signIn();

    const fixture = TestBed.createComponent(CheckoutSuccessPage);
    fixture.detectChanges();

    // CartStore initial read from sign-in effect + first poll
    http.expectOne('/api/cart').flush({ id: 'cart-1', items: [{ quantity: 1 }], total: 129.6 });
    await Promise.resolve();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('Confirming your payment');
    expect(view.textContent).not.toContain('Thank you for your order');

    http.expectOne('/api/payments/sessions/cs_test_poll').flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      sessionId: 'cs_test_poll',
      status: 1, // Pending
      isConfirmedByWebhook: false,
      amount: 129.6,
      currency: 'USD',
      completedAt: null,
    });
    fixture.detectChanges();
    expect(view.textContent).toContain('Confirming your payment');

    vi.advanceTimersByTime(1000);
    http.expectOne('/api/payments/sessions/cs_test_poll').flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      sessionId: 'cs_test_poll',
      status: 3, // Succeeded
      isConfirmedByWebhook: true,
      amount: 129.6,
      currency: 'USD',
      completedAt: '2026-12-02T18:05:00Z',
    });

    // Cart refresh + OrderDetails enrichment
    http.expectOne('/api/cart').flush({ id: 'cart-1', items: [], total: 0 });
    http.expectOne('/api/orders/' + orderId).flush(sampleOrder({ status: 2, paymentStatus: 3 }));
    fixture.detectChanges();

    expect(view.textContent).toContain('Thank you for your order');
    expect(view.textContent).toContain('NS-20261202-STRIPE01');
    expect(view.textContent).toContain('USD');
    expect(view.querySelector('a[href="/orders/' + orderId + '"]')).not.toBeNull();

    // Verify polling stopped
    vi.advanceTimersByTime(5000);
    http.expectNone('/api/payments/sessions/cs_test_poll');
  });

  it('CheckoutSuccessPage handles Processing, Failed (with failureReason), and Expired states', async () => {
    configure({ session_id: 'cs_test_async', order_id: orderId });
    await signIn();

    const processingFixture = TestBed.createComponent(CheckoutSuccessPage);
    processingFixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await Promise.resolve();
    http.expectOne('/api/payments/sessions/cs_test_async').flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      sessionId: 'cs_test_async',
      status: 'Processing',
      isConfirmedByWebhook: false,
      amount: 129.6,
      currency: 'USD',
      completedAt: null,
    });
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/orders/' + orderId).flush(sampleOrder());
    processingFixture.detectChanges();
    expect(processingFixture.nativeElement.textContent).toContain('Payment received & processing');

    // Failed state with failureReason
    configure({ session_id: 'cs_test_fail', order_id: orderId });
    await signIn();
    const failFixture = TestBed.createComponent(CheckoutSuccessPage);
    failFixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/payments/sessions/cs_test_fail').flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      sessionId: 'cs_test_fail',
      status: 4, // Failed
      isConfirmedByWebhook: false,
      amount: 129.6,
      currency: 'USD',
      completedAt: null,
    });
    http.expectOne('/api/payments/orders/' + orderId).flush({
      id: paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      customerId: 'customer-1',
      provider: 'stripe',
      status: 4,
      amount: 129.6,
      currency: 'USD',
      sessionId: 'cs_test_fail',
      paymentIntentId: 'pi_1',
      refundId: null,
      checkoutUrl: null,
      failureCode: 'insufficient_funds',
      failureReason: 'Your card has insufficient funds.',
      failureCount: 1,
      createdAt: '2026-12-02T18:00:00Z',
      expiresAt: null,
      completedAt: null,
      failedAt: '2026-12-02T18:02:00Z',
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
    });
    failFixture.detectChanges();
    expect(failFixture.nativeElement.textContent).toContain('Your card has insufficient funds.');

    // Expired state
    configure({ session_id: 'cs_test_exp', order_id: orderId });
    await signIn();
    const expFixture = TestBed.createComponent(CheckoutSuccessPage);
    expFixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/payments/sessions/cs_test_exp').flush({
      paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      sessionId: 'cs_test_exp',
      status: 5, // Expired
      isConfirmedByWebhook: false,
      amount: 129.6,
      currency: 'USD',
      completedAt: null,
    });
    http.expectOne('/api/payments/orders/' + orderId).flush({}, { status: 404, statusText: 'Not Found' });
    expFixture.detectChanges();
    expect(expFixture.nativeElement.textContent).toContain('Your payment session expired');
  });

  it('CheckoutSuccessPage times out cleanly, allows manual retry, and unsubscribes on destroy', async () => {
    vi.useFakeTimers();
    configure({ session_id: 'cs_test_slow', order_id: orderId }, { intervalMs: 500, maxAttempts: 2 });
    await signIn();

    const fixture = TestBed.createComponent(CheckoutSuccessPage);
    fixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });

    // Attempt 1 -> Pending
    http.expectOne('/api/payments/sessions/cs_test_slow').flush({
      paymentId, orderId, orderNumber: 'NS-20261202-STRIPE01', sessionId: 'cs_test_slow',
      status: 1, isConfirmedByWebhook: false, amount: 129.6, currency: 'USD', completedAt: null,
    });
    vi.advanceTimersByTime(500);

    // Attempt 2 (max) -> Pending -> timeout
    http.expectOne('/api/payments/sessions/cs_test_slow').flush({
      paymentId, orderId, orderNumber: 'NS-20261202-STRIPE01', sessionId: 'cs_test_slow',
      status: 1, isConfirmedByWebhook: false, amount: 129.6, currency: 'USD', completedAt: null,
    });
    fixture.detectChanges();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('still being confirmed by Stripe');

    // Manual retry
    const retryBtn = Array.from(view.querySelectorAll('button')).find(b => b.textContent?.includes('Check status again'))!;
    retryBtn.click();
    fixture.detectChanges();
    http.expectOne('/api/payments/sessions/cs_test_slow').flush({
      paymentId, orderId, orderNumber: 'NS-20261202-STRIPE01', sessionId: 'cs_test_slow',
      status: 1, isConfirmedByWebhook: false, amount: 129.6, currency: 'USD', completedAt: null,
    });

    // Destroy before next scheduled timer tick -> must not issue further requests
    fixture.destroy();
    vi.advanceTimersByTime(2000);
    http.expectNone('/api/payments/sessions/cs_test_slow');
  });

  it('CheckoutSuccessPage handles missing session_id and redirects on 401 preserving returnUrl', async () => {
    configure({});
    await signIn();
    const missingFixture = TestBed.createComponent(CheckoutSuccessPage);
    missingFixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    expect(missingFixture.nativeElement.textContent).toContain('session identifier is missing');

    configure({ session_id: 'cs_unauth', order_id: orderId });
    await signIn();
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const unauthFixture = TestBed.createComponent(CheckoutSuccessPage);
    unauthFixture.detectChanges();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    http.expectOne('/api/payments/sessions/cs_unauth').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(navSpy).toHaveBeenCalledWith(['/sign-in'], expect.objectContaining({ replaceUrl: true }));
  });

  it('CheckoutCancelPage resumes payment via PaymentsApi and cancels PendingPayment orders', async () => {
    configure({ order_id: orderId });
    await signIn();

    const fixture = TestBed.createComponent(CheckoutCancelPage);
    fixture.detectChanges();

    http.expectOne('/api/orders/' + orderId).flush(sampleOrder());
    http.expectOne('/api/payments/orders/' + orderId).flush({
      id: paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      customerId: 'customer-1',
      provider: 'stripe',
      status: 1,
      amount: 129.6,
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
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('have not been charged');

    // Resume payment
    const resumeBtn = Array.from(view.querySelectorAll('button')).find(b => b.textContent?.includes('Resume payment with Stripe'))!;
    resumeBtn.click();
    await Promise.resolve();
    const resumeReq = http.expectOne('/api/payments/orders/' + orderId + '/checkout-session');
    expect(resumeReq.request.method).toBe('POST');
    resumeReq.flush({
      paymentId,
      orderId,
      provider: 'stripe',
      paymentReference: 'cs_test_123',
      sessionId: 'cs_test_123',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
      paymentIntentId: null,
      status: 'pending',
      amount: 129.6,
      currency: 'USD',
      expiresAtUtc: '2026-12-02T18:30:00Z',
    });
    await fixture.whenStable();
    expect(redirectMock.redirectToStripeCheckout).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test_123');

    // Separate instance to test Cancel order
    configure({ order_id: orderId });
    await signIn();
    const cancelFixture = TestBed.createComponent(CheckoutCancelPage);
    cancelFixture.detectChanges();
    http.expectOne('/api/orders/' + orderId).flush(sampleOrder());
    http.expectOne('/api/payments/orders/' + orderId).flush({}, { status: 404, statusText: 'Not Found' });
    await cancelFixture.whenStable();
    cancelFixture.detectChanges();

    const cancelView: HTMLElement = cancelFixture.nativeElement;
    const cancelBtn = Array.from(cancelView.querySelectorAll('button')).find(b => b.textContent?.includes('Cancel order'))!;
    cancelBtn.click();
    await Promise.resolve();
    const cancelReq = http.expectOne('/api/orders/' + orderId + '/cancel');
    expect(cancelReq.request.method).toBe('POST');
    cancelReq.flush(sampleOrder({ status: 6, paymentStatus: 6, cancellationReason: 'Customer cancelled.' }));
    await cancelFixture.whenStable();
    cancelFixture.detectChanges();

    expect(cancelView.textContent).toContain('reserved inventory has been released');
    expect(Array.from(cancelView.querySelectorAll('button')).some(b => b.textContent?.includes('Resume payment'))).toBe(false);
  });

  it('CheckoutCancelPage shows accurate state without retry buttons for already-paid orders', async () => {
    configure({ order_id: orderId });
    await signIn();

    const fixture = TestBed.createComponent(CheckoutCancelPage);
    fixture.detectChanges();

    http.expectOne('/api/orders/' + orderId).flush(sampleOrder({ status: 2, paymentStatus: 3 }));
    http.expectOne('/api/payments/orders/' + orderId).flush({
      id: paymentId,
      orderId,
      orderNumber: 'NS-20261202-STRIPE01',
      customerId: 'customer-1',
      provider: 'stripe',
      status: 3,
      amount: 129.6,
      currency: 'USD',
      sessionId: 'cs_test_123',
      paymentIntentId: 'pi_123',
      refundId: null,
      checkoutUrl: null,
      failureCode: null,
      failureReason: null,
      failureCount: 0,
      createdAt: '2026-12-02T18:00:00Z',
      expiresAt: null,
      completedAt: '2026-12-02T18:05:00Z',
      failedAt: null,
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('This order is already paid');
    expect(Array.from(view.querySelectorAll('button')).some(b => b.textContent?.includes('Resume payment'))).toBe(false);
  });
});
