import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CheckoutSummary,
  OrderDetails,
  OrderPlacedInfo,
  normalizePaymentMethod,
} from '../../core/api/orders';
import { bearerInterceptor } from '../../core/auth/bearer';
import { Session } from '../../core/auth/session';
import { API_ORIGIN } from '../../core/config/storefront';
import { ExternalRedirectService } from '../../core/navigation/external-redirect';
import { OrderDetailPage } from '../orders/order-detail-page';
import { OrdersPage } from '../orders/orders-page';
import { buildOrderTimeline } from '../orders/order-status-badge';
import { CheckoutPage } from './checkout-page';

const orderId = '99999999-9999-4999-8999-999999999999';
const productId = '11111111-1111-4111-8111-111111111111';

const sampleSummary = (): CheckoutSummary => ({
  items: [
    {
      productId,
      productVariantId: null,
      productName: 'Linen Overshirt',
      productSku: 'SHIRT-01',
      variantSku: null,
      size: 'M',
      color: 'Sand',
      imageUrl: null,
      quantity: 1,
      unitPrice: 95,
      cartUnitPrice: 95,
      lineTotal: 95,
      availableQuantity: 8,
      isAvailable: true,
      priceChanged: false,
      availabilityIssue: null,
    },
  ],
  shippingMethodCode: 'standard',
  shippingMethodName: 'Standard Shipping',
  appliedCouponCode: null,
  subtotal: 95,
  discountAmount: 0,
  shippingCost: 9.99,
  taxAmount: 7.6,
  totalAmount: 112.59,
  currency: 'USD',
  canPlaceOrder: true,
  hasPriceChanges: false,
  availableShippingMethods: [
    { code: 'standard', displayName: 'Standard Shipping', cost: 9.99, isFree: false },
  ],
});

const sampleCodOrder = (overrides: Partial<OrderDetails> = {}): OrderDetails => ({
  id: orderId,
  orderNumber: 'NS-20261211-COD0001',
  customerId: 'customer-1',
  status: 'pendingPayment',
  paymentStatus: 'pending',
  paymentMethod: 'cashOnDelivery',
  shippingAddress: {
    recipientName: 'Amira Hassan',
    line1: '10 Nile Ave',
    line2: null,
    city: 'Cairo',
    stateOrProvince: null,
    postalCode: '11511',
    country: 'Egypt',
    phone: '+201000000000',
  },
  billingAddress: null,
  shippingMethodCode: 'standard',
  shippingMethodName: 'Standard Shipping',
  couponCode: null,
  subtotal: 95,
  discountAmount: 0,
  shippingCost: 9.99,
  taxAmount: 7.6,
  totalAmount: 112.59,
  currency: 'USD',
  reservationId: '33333333-3333-4333-8333-333333333333',
  reservationExpiresAt: '2026-12-11T12:15:00Z',
  paymentProvider: 'cash_on_delivery',
  paymentIntentId: 'cod-5555',
  paymentFailureReason: null,
  cancellationReason: null,
  refundReason: null,
  shippingCarrier: null,
  shippingTrackingNumber: null,
  createdAt: '2026-12-11T12:00:00Z',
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
      productName: 'Linen Overshirt',
      productSku: 'SHIRT-01',
      variantSku: null,
      effectiveSku: 'SHIRT-01',
      size: 'M',
      color: 'Sand',
      imageUrl: null,
      unitPrice: 95,
      quantity: 1,
      lineTotal: 95,
      currency: 'USD',
    },
  ],
  ...overrides,
});

describe('Cash on Delivery (COD) storefront flows', () => {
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
      accessToken: 'tok-cod',
      accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      refreshToken: 'ref-cod',
      refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
    await login;
  }

  it('normalizes payment methods and builds COD timeline without online Paid gate', () => {
    expect(normalizePaymentMethod(undefined)).toBe('Stripe');
    expect(normalizePaymentMethod(1)).toBe('Stripe');
    expect(normalizePaymentMethod('stripe')).toBe('Stripe');
    expect(normalizePaymentMethod(2)).toBe('CashOnDelivery');
    expect(normalizePaymentMethod('cashOnDelivery')).toBe('CashOnDelivery');
    expect(normalizePaymentMethod('CashOnDelivery')).toBe('CashOnDelivery');

    const codSteps = buildOrderTimeline('Processing', true);
    expect(codSteps.map(s => s.key)).toEqual(['PendingPayment', 'Processing', 'Shipped', 'Delivered']);
    expect(codSteps[0].label).toBe('Order placed');
    expect(codSteps[1].current).toBe(true);
  });

  it('CheckoutPage defaults to Stripe and submits COD without redirecting to Stripe', async () => {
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
    const stripeRadio = view.querySelector<HTMLInputElement>('#pay-stripe')!;
    const codRadio = view.querySelector<HTMLInputElement>('#pay-cashOnDelivery')!;
    expect(stripeRadio.checked).toBe(true);
    expect(codRadio.checked).toBe(false);

    // Select Cash on Delivery
    codRadio.checked = true;
    codRadio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(view.textContent).toContain('Place order (Cash on Delivery)');
    expect(view.textContent).toContain('collected in cash when your order is delivered');

    const setVal = (id: string, value: string) => {
      const input = view.querySelector<HTMLInputElement>('#' + id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    setVal('ship-name', 'Amira Hassan');
    setVal('ship-line1', '10 Nile Ave');
    setVal('ship-city', 'Cairo');
    setVal('ship-postal', '11511');
    setVal('ship-country', 'Egypt');
    fixture.detectChanges();

    view.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { cancelable: true }));
    await Promise.resolve();

    const validateReq = http.expectOne('/api/checkout/validate');
    expect(validateReq.request.body.paymentMethod).toBe('cashOnDelivery');
    validateReq.flush({ isValid: true, summary: sampleSummary() });
    await Promise.resolve();

    const placeReq = http.expectOne('/api/checkout/place-order');
    expect(placeReq.request.body.paymentMethod).toBe('cashOnDelivery');
    placeReq.flush({
      order: sampleCodOrder(),
      payment: {
        provider: 'cash_on_delivery',
        paymentIntentId: 'cod-5555',
        clientSecret: null,
        status: 'pending',
        checkoutUrl: null,
        sessionId: null,
        expiresAtUtc: null,
        paymentMethod: 'cashOnDelivery',
      },
    });
    await Promise.resolve();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await fixture.whenStable();

    expect(redirectMock.redirectToStripeCheckout).not.toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith(
      ['/orders', orderId],
      expect.objectContaining({
        replaceUrl: true,
        info: expect.any(OrderPlacedInfo),
      }),
    );
  });

  it('OrderDetailPage shows Cash on Delivery guidance and hides Complete payment button', async () => {
    await signIn();
    routeParams$.next(convertToParamMap({ orderId }));

    const fixture = TestBed.createComponent(OrderDetailPage);
    fixture.detectChanges();

    http.expectOne('/api/orders/' + orderId).flush(sampleCodOrder());
    http.expectOne('/api/payments/orders/' + orderId).flush({
      id: '55555555-5555-4555-8555-555555555555',
      orderId,
      orderNumber: 'NS-20261211-COD0001',
      customerId: 'customer-1',
      provider: 'cash_on_delivery',
      paymentMethod: 'cashOnDelivery',
      status: 'pending',
      amount: 112.59,
      currency: 'USD',
      sessionId: null,
      paymentIntentId: null,
      refundId: null,
      checkoutUrl: null,
      failureCode: null,
      failureReason: null,
      failureCount: 0,
      createdAt: '2026-12-11T12:00:00Z',
      expiresAt: null,
      completedAt: null,
      failedAt: null,
      expiredAt: null,
      cancelledAt: null,
      refundedAt: null,
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    expect(view.textContent).toContain('NS-20261211-COD0001');
    expect(view.textContent).toContain('Cash on Delivery');
    expect(view.textContent).toContain('Pending (Pay on delivery)');
    expect(view.textContent).toContain('collected in cash upon delivery');
    expect(Array.from(view.querySelectorAll('button')).some(b => b.textContent?.includes('Complete payment'))).toBe(false);
    expect(Array.from(view.querySelectorAll('button')).some(b => b.textContent?.includes('Cancel order'))).toBe(true);
  });

  it('OrdersPage shows View details instead of Complete payment for pending COD orders', async () => {
    await signIn();

    const fixture = TestBed.createComponent(OrdersPage);
    fixture.detectChanges();

    http.expectOne('/api/orders?page=1&pageSize=10').flush({
      page: 1,
      pageSize: 10,
      totalCount: 2,
      items: [
        {
          id: orderId,
          orderNumber: 'NS-20261211-COD0001',
          customerId: 'customer-1',
          status: 'pendingPayment',
          paymentStatus: 'pending',
          paymentMethod: 'cashOnDelivery',
          itemCount: 1,
          subtotal: 95,
          discountAmount: 0,
          shippingCost: 9.99,
          taxAmount: 7.6,
          totalAmount: 112.59,
          currency: 'USD',
          createdAt: '2026-12-11T12:00:00Z',
          paidAt: null,
          shippedAt: null,
          deliveredAt: null,
          cancelledAt: null,
          refundedAt: null,
        },
        {
          id: '88888888-8888-4888-8888-888888888888',
          orderNumber: 'NS-20261211-STR0001',
          customerId: 'customer-1',
          status: 'pendingPayment',
          paymentStatus: 'pending',
          paymentMethod: 'stripe',
          itemCount: 1,
          subtotal: 95,
          discountAmount: 0,
          shippingCost: 9.99,
          taxAmount: 7.6,
          totalAmount: 112.59,
          currency: 'USD',
          createdAt: '2026-12-11T12:00:00Z',
          paidAt: null,
          shippedAt: null,
          deliveredAt: null,
          cancelledAt: null,
          refundedAt: null,
        },
      ],
    });
    await fixture.whenStable();
    fixture.detectChanges();

    const rows = Array.from(fixture.nativeElement.querySelectorAll('.order-row')) as HTMLElement[];
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('Cash on Delivery');
    expect(rows[0].textContent).toContain('View details');
    expect(rows[0].textContent).not.toContain('Complete payment');
    expect(rows[1].textContent).toContain('Complete payment');
  });
});
