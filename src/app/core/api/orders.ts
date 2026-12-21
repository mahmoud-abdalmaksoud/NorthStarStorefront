import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Page } from './catalog';
import { Api } from './http';

export type OrderStatusName =
  | 'PendingPayment'
  | 'Paid'
  | 'Processing'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'PaymentFailed'
  | 'Refunded';

export type PaymentStatusName =
  | 'Pending'
  | 'Authorized'
  | 'Captured'
  | 'Failed'
  | 'Refunded'
  | 'Cancelled';

export type PaymentMethodName = 'Stripe' | 'CashOnDelivery';
export type PaymentMethodApiValue = 'stripe' | 'cashOnDelivery';
export type PaymentMethodValue = PaymentMethodName | PaymentMethodApiValue | number;

export type OrderStatusValue = OrderStatusName | Uncapitalize<OrderStatusName> | number;
export type PaymentStatusValue = PaymentStatusName | Uncapitalize<PaymentStatusName> | number;

const ORDER_STATUS_BY_NUMBER: Record<number, OrderStatusName> = {
  1: 'PendingPayment',
  2: 'Paid',
  3: 'Processing',
  4: 'Shipped',
  5: 'Delivered',
  6: 'Cancelled',
  7: 'PaymentFailed',
  8: 'Refunded',
};

const ORDER_STATUS_BY_NAME: Record<string, OrderStatusName> = {
  pendingpayment: 'PendingPayment',
  paid: 'Paid',
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  paymentfailed: 'PaymentFailed',
  refunded: 'Refunded',
};

const PAYMENT_STATUS_BY_NUMBER: Record<number, PaymentStatusName> = {
  1: 'Pending',
  2: 'Authorized',
  3: 'Captured',
  4: 'Failed',
  5: 'Refunded',
  6: 'Cancelled',
};

const PAYMENT_STATUS_BY_NAME: Record<string, PaymentStatusName> = {
  pending: 'Pending',
  authorized: 'Authorized',
  captured: 'Captured',
  failed: 'Failed',
  refunded: 'Refunded',
  cancelled: 'Cancelled',
};

const PAYMENT_METHOD_BY_NUMBER: Record<number, PaymentMethodName> = {
  1: 'Stripe',
  2: 'CashOnDelivery',
};

const PAYMENT_METHOD_BY_NAME: Record<string, PaymentMethodName> = {
  stripe: 'Stripe',
  cashondelivery: 'CashOnDelivery',
  cash_on_delivery: 'CashOnDelivery',
};

export function normalizeOrderStatus(value: OrderStatusValue): OrderStatusName {
  if (typeof value === 'number') return ORDER_STATUS_BY_NUMBER[value] ?? 'PendingPayment';
  return ORDER_STATUS_BY_NAME[value.trim().toLowerCase()] ?? 'PendingPayment';
}

export function normalizePaymentStatus(value: PaymentStatusValue): PaymentStatusName {
  if (typeof value === 'number') return PAYMENT_STATUS_BY_NUMBER[value] ?? 'Pending';
  return PAYMENT_STATUS_BY_NAME[value.trim().toLowerCase()] ?? 'Pending';
}

export function normalizePaymentMethod(value?: PaymentMethodValue | null): PaymentMethodName {
  if (value === null || value === undefined) return 'Stripe';
  if (typeof value === 'number') return PAYMENT_METHOD_BY_NUMBER[value] ?? 'Stripe';
  return PAYMENT_METHOD_BY_NAME[value.trim().toLowerCase()] ?? 'Stripe';
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethodName, string> = {
  Stripe: 'Stripe (Online Payment)',
  CashOnDelivery: 'Cash on Delivery',
};

export function formatVariantLabel(size: string | null, color: string | null): string {
  if (size && color) return `${size} / ${color}`;
  return size || color || '';
}

export const ORDER_STATUS_LABELS: Record<OrderStatusName, string> = {
  PendingPayment: 'Pending payment',
  Paid: 'Paid',
  Processing: 'Processing',
  Shipped: 'Shipped',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
  PaymentFailed: 'Payment failed',
  Refunded: 'Refunded',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatusName, string> = {
  Pending: 'Awaiting payment',
  Authorized: 'Authorized',
  Captured: 'Paid',
  Failed: 'Payment failed',
  Refunded: 'Refunded',
  Cancelled: 'Cancelled',
};

export interface OrderAddress {
  recipientName: string;
  line1: string;
  line2: string | null;
  city: string;
  stateOrProvince: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
}

export interface CheckoutShippingMethod {
  code: string;
  displayName: string;
  cost: number;
  isFree: boolean;
}

export interface CheckoutItem {
  productId: string;
  productVariantId: string | null;
  productName: string;
  productSku: string;
  variantSku: string | null;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  cartUnitPrice: number | null;
  lineTotal: number;
  availableQuantity: number;
  isAvailable: boolean;
  priceChanged: boolean;
  availabilityIssue: string | null;
}

export interface CheckoutSummary {
  items: CheckoutItem[];
  shippingMethodCode: string;
  shippingMethodName: string;
  appliedCouponCode: string | null;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  canPlaceOrder: boolean;
  hasPriceChanges: boolean;
  availableShippingMethods: CheckoutShippingMethod[];
}

export interface CheckoutValidationResult {
  isValid: boolean;
  summary: CheckoutSummary;
}

export interface CheckoutRequestPayload {
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress | null;
  shippingMethodCode: string;
  couponCode: string | null;
  expectedTotal: number | null;
  paymentMethod?: PaymentMethodApiValue;
}

export interface PaymentInitiation {
  provider: string;
  paymentIntentId: string;
  clientSecret: string | null;
  status: string;
  checkoutUrl?: string | null;
  sessionId?: string | null;
  expiresAtUtc?: string | null;
  paymentMethod?: PaymentMethodValue;
}

export interface OrderItem {
  id: string;
  productId: string;
  productVariantId: string | null;
  productName: string;
  productSku: string;
  variantSku: string | null;
  effectiveSku: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  currency: string;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  customerId: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  paymentMethod?: PaymentMethodValue;
}

export interface OrderDetails {
  id: string;
  orderNumber: string;
  customerId: string;
  status: OrderStatusValue;
  paymentStatus: PaymentStatusValue;
  paymentMethod?: PaymentMethodValue;
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress | null;
  shippingMethodCode: string;
  shippingMethodName: string;
  couponCode: string | null;
  subtotal: number;
  discountAmount: number;
  shippingCost: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  reservationId: string | null;
  reservationExpiresAt: string | null;
  paymentProvider: string | null;
  paymentIntentId: string | null;
  paymentFailureReason: string | null;
  cancellationReason: string | null;
  refundReason: string | null;
  shippingCarrier: string | null;
  shippingTrackingNumber: string | null;
  createdAt: string;
  updatedAt: string | null;
  paidAt: string | null;
  processingStartedAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  items: OrderItem[];
}

export interface PlaceOrderResult {
  order: OrderDetails;
  payment: PaymentInitiation;
}

export interface CheckoutSummaryQuery {
  shippingMethodCode?: string;
  couponCode?: string;
  country?: string;
  state?: string;
}

export class OrderPlacedInfo {
  constructor(readonly payment: PaymentInitiation) {}
}

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly api = inject(Api);

  checkoutSummary(query: CheckoutSummaryQuery = {}) {
    let params = new HttpParams();
    if (query.shippingMethodCode?.trim()) params = params.set('shippingMethodCode', query.shippingMethodCode.trim());
    if (query.couponCode?.trim()) params = params.set('couponCode', query.couponCode.trim());
    if (query.country?.trim()) params = params.set('country', query.country.trim());
    if (query.state?.trim()) params = params.set('state', query.state.trim());
    return this.api.get<CheckoutSummary>('/checkout/summary', params, true);
  }

  validateCheckout(payload: CheckoutRequestPayload) {
    return this.api.write<CheckoutValidationResult>('POST', '/checkout/validate', payload, true);
  }

  placeOrder(payload: CheckoutRequestPayload, idempotencyKey: string) {
    return this.api.write<PlaceOrderResult>('POST', '/checkout/place-order', payload, true, {
      'Idempotency-Key': idempotencyKey,
    });
  }

  orders(page = 1, pageSize = 10, status?: OrderStatusName) {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (status) params = params.set('status', status);
    return this.api.get<Page<OrderSummary>>('/orders', params, true);
  }

  order(orderId: string) {
    return this.api.get<OrderDetails>('/orders/' + encodeURIComponent(orderId), undefined, true);
  }

  cancelOrder(orderId: string, reason: string) {
    return this.api.write<OrderDetails>('POST', '/orders/' + encodeURIComponent(orderId) + '/cancel', { reason }, true);
  }
}
