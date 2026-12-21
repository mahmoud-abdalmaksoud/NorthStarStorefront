import { Injectable, inject } from '@angular/core';
import { Api } from './http';
import { PaymentMethodValue } from './orders';

export type PaymentLifecycleStatusName =
  | 'Pending'
  | 'Processing'
  | 'Succeeded'
  | 'Failed'
  | 'Expired'
  | 'Cancelled'
  | 'Refunded';

export type PaymentLifecycleStatusValue =
  | PaymentLifecycleStatusName
  | Uncapitalize<PaymentLifecycleStatusName>
  | number;

const PAYMENT_LIFECYCLE_BY_NUMBER: Record<number, PaymentLifecycleStatusName> = {
  1: 'Pending',
  2: 'Processing',
  3: 'Succeeded',
  4: 'Failed',
  5: 'Expired',
  6: 'Cancelled',
  7: 'Refunded',
};

const PAYMENT_LIFECYCLE_BY_NAME: Record<string, PaymentLifecycleStatusName> = {
  pending: 'Pending',
  processing: 'Processing',
  succeeded: 'Succeeded',
  failed: 'Failed',
  expired: 'Expired',
  cancelled: 'Cancelled',
  refunded: 'Refunded',
};

export function normalizePaymentLifecycleStatus(value: PaymentLifecycleStatusValue): PaymentLifecycleStatusName {
  if (typeof value === 'number') return PAYMENT_LIFECYCLE_BY_NUMBER[value] ?? 'Pending';
  return PAYMENT_LIFECYCLE_BY_NAME[value.trim().toLowerCase()] ?? 'Pending';
}

export const PAYMENT_LIFECYCLE_LABELS: Record<PaymentLifecycleStatusName, string> = {
  Pending: 'Awaiting payment',
  Processing: 'Payment processing',
  Succeeded: 'Payment confirmed',
  Failed: 'Payment failed',
  Expired: 'Session expired',
  Cancelled: 'Payment cancelled',
  Refunded: 'Refunded',
};

export interface InitiatedCheckoutPayment {
  paymentId: string;
  orderId: string;
  provider: string;
  paymentReference: string;
  sessionId: string;
  checkoutUrl: string;
  paymentIntentId: string | null;
  status: string;
  amount: number;
  currency: string;
  expiresAtUtc: string | null;
  paymentMethod?: PaymentMethodValue;
}

export interface CheckoutSessionStatus {
  paymentId: string;
  orderId: string;
  orderNumber: string;
  sessionId: string;
  status: PaymentLifecycleStatusValue;
  isConfirmedByWebhook: boolean;
  amount: number;
  currency: string;
  completedAt: string | null;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  provider: string;
  status: PaymentLifecycleStatusValue;
  amount: number;
  currency: string;
  sessionId: string | null;
  paymentIntentId: string | null;
  refundId: string | null;
  checkoutUrl: string | null;
  failureCode: string | null;
  failureReason: string | null;
  failureCount: number;
  createdAt: string;
  expiresAt: string | null;
  completedAt: string | null;
  failedAt: string | null;
  expiredAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  paymentMethod?: PaymentMethodValue;
}

@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private readonly api = inject(Api);

  createCheckoutSession(orderId: string, idempotencyKey?: string) {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return this.api.write<InitiatedCheckoutPayment>(
      'POST',
      '/payments/orders/' + encodeURIComponent(orderId) + '/checkout-session',
      undefined,
      true,
      headers,
    );
  }

  sessionStatus(sessionId: string) {
    return this.api.get<CheckoutSessionStatus>(
      '/payments/sessions/' + encodeURIComponent(sessionId.trim()),
      undefined,
      true,
    );
  }

  orderPayment(orderId: string) {
    return this.api.get<PaymentRecord>(
      '/payments/orders/' + encodeURIComponent(orderId),
      undefined,
      true,
    );
  }
}
