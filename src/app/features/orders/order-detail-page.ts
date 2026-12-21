import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormField, form, maxLength, required, submit } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, map, of, switchMap } from 'rxjs';
import { shopError } from '../../core/api/http';
import { loadState } from '../../core/api/load-state';
import {
  OrderDetails,
  OrderPlacedInfo,
  OrdersApi,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PaymentInitiation,
  formatVariantLabel,
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizePaymentStatus,
} from '../../core/api/orders';
import {
  PAYMENT_LIFECYCLE_LABELS,
  PaymentsApi,
  normalizePaymentLifecycleStatus,
} from '../../core/api/payments';
import { ExternalRedirectService, isTrustedStripeCheckoutUrl } from '../../core/navigation/external-redirect';
import { Feedback } from '../../shared/feedback';
import { Price } from '../../shared/price';
import { ProductImageView } from '../../shared/product-image';
import { OrderStatusBadge, buildOrderTimeline } from './order-status-badge';

@Component({
  imports: [RouterLink, DatePipe, FormField, Feedback, Price, ProductImageView, OrderStatusBadge],
  templateUrl: './order-detail-page.html',
  styleUrl: './order-detail-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ordersApi = inject(OrdersApi);
  private readonly paymentsApi = inject(PaymentsApi);
  private readonly externalRedirect = inject(ExternalRedirectService);

  private readonly navInfo = this.router.currentNavigation()?.extras.info;
  protected readonly placedPayment = signal<PaymentInitiation | null>(
    this.navInfo instanceof OrderPlacedInfo ? this.navInfo.payment : null,
  );

  protected readonly retry = signal(0);
  private readonly updatedOrder = signal<OrderDetails | null>(null);

  private readonly orderId = toSignal(this.route.paramMap.pipe(map(p => p.get('orderId') ?? '')), { initialValue: '' });

  private readonly requestKey = computed(() => ({ id: this.orderId(), retry: this.retry() }));

  private readonly loaded = toSignal(
    toObservable(this.requestKey).pipe(
      switchMap(({ id }) => loadState(this.ordersApi.order(id))),
    ),
  );

  protected readonly payment = toSignal(
    toObservable(this.requestKey).pipe(
      switchMap(({ id }) => id ? this.paymentsApi.orderPayment(id).pipe(catchError(() => of(null))) : of(null)),
    ),
    { initialValue: null },
  );

  protected readonly state = computed(() => {
    const fresh = this.updatedOrder();
    if (fresh && fresh.id === this.orderId()) {
      return { status: 'ready', data: fresh } as const;
    }
    return this.loaded();
  });

  protected readonly orderStatus = computed(() => {
    const current = this.state();
    return current?.status === 'ready' ? normalizeOrderStatus(current.data.status) : null;
  });

  protected readonly paymentLifecycleStatus = computed(() => {
    const record = this.payment();
    return record ? normalizePaymentLifecycleStatus(record.status) : null;
  });

  protected readonly paymentMethod = computed(() => {
    const current = this.state();
    if (current?.status === 'ready') {
      if (current.data.paymentMethod !== undefined) {
        return normalizePaymentMethod(current.data.paymentMethod);
      }
      if (current.data.paymentProvider === 'cash_on_delivery') {
        return 'CashOnDelivery';
      }
    }
    const record = this.payment();
    if (record?.paymentMethod !== undefined) {
      return normalizePaymentMethod(record.paymentMethod);
    }
    if (record?.provider === 'cash_on_delivery') {
      return 'CashOnDelivery';
    }
    const placed = this.placedPayment();
    if (placed?.paymentMethod !== undefined) {
      return normalizePaymentMethod(placed.paymentMethod);
    }
    if (placed?.provider === 'cash_on_delivery') {
      return 'CashOnDelivery';
    }
    return 'Stripe';
  });

  protected readonly isCod = computed(() => this.paymentMethod() === 'CashOnDelivery');
  protected readonly paymentMethodLabel = computed(() => PAYMENT_METHOD_LABELS[this.paymentMethod()]);

  protected readonly paymentStatusLabel = computed(() => {
    const lifecycle = this.paymentLifecycleStatus();
    if (this.isCod()) {
      const current = this.state();
      const orderPayStatus = current?.status === 'ready' ? normalizePaymentStatus(current.data.paymentStatus) : null;
      if (orderPayStatus === 'Captured' || lifecycle === 'Succeeded') return 'Paid (Cash collected)';
      if (orderPayStatus === 'Cancelled' || lifecycle === 'Cancelled') return 'Cancelled';
      if (orderPayStatus === 'Refunded' || lifecycle === 'Refunded') return 'Refunded';
      return 'Pending (Pay on delivery)';
    }
    if (lifecycle) return PAYMENT_LIFECYCLE_LABELS[lifecycle];
    const current = this.state();
    return current?.status === 'ready' ? PAYMENT_STATUS_LABELS[normalizePaymentStatus(current.data.paymentStatus)] : '';
  });

  protected readonly paymentFailureReason = computed(() => {
    const current = this.state();
    const orderReason = current?.status === 'ready' ? current.data.paymentFailureReason : null;
    return this.payment()?.failureReason || orderReason || null;
  });

  protected readonly isRefunded = computed(() =>
    this.paymentLifecycleStatus() === 'Refunded' || this.orderStatus() === 'Refunded',
  );

  protected readonly timeline = computed(() => {
    const status = this.orderStatus();
    return status ? buildOrderTimeline(status, this.isCod()) : [];
  });

  protected readonly canCancel = computed(() => this.orderStatus() === 'PendingPayment');
  protected readonly canCompletePayment = computed(() => {
    if (this.isCod()) return false;
    const lifecycle = this.paymentLifecycleStatus();
    return this.orderStatus() === 'PendingPayment' && lifecycle !== 'Succeeded' && lifecycle !== 'Processing';
  });
  protected readonly variantLabel = formatVariantLabel;

  protected readonly paying = signal(false);
  protected readonly payError = signal('');

  protected readonly cancelOpen = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly cancelError = signal('');
  protected readonly cancelSuccess = signal('');

  protected readonly cancelModel = signal({ reason: '' });
  protected readonly cancelForm = form(this.cancelModel, p => {
    required(p.reason, { message: 'Enter a brief reason for cancelling this order.' });
    maxLength(p.reason, 500, { message: 'Cancellation reason must be 500 characters or fewer.' });
  });

  protected async completePayment(orderId: string) {
    if (this.paying() || this.cancelling()) return;
    this.payError.set('');
    this.paying.set(true);
    try {
      const initiated = await firstValueFrom(this.paymentsApi.createCheckoutSession(orderId));
      const checkoutUrl = initiated.checkoutUrl?.trim();
      if (!isTrustedStripeCheckoutUrl(checkoutUrl)) {
        this.payError.set('We could not verify the Stripe Checkout link. Please try again.');
        this.paying.set(false);
        return;
      }

      if (!this.externalRedirect.redirectToStripeCheckout(checkoutUrl)) {
        this.payError.set('Unable to redirect to Stripe Checkout automatically.');
        this.paying.set(false);
      }
    } catch (cause) {
      const err = shopError(cause);
      this.payError.set(err.message);
      this.paying.set(false);
      if (err.code === 'payments.order_not_payable') {
        this.updatedOrder.set(null);
        this.retry.update(v => v + 1);
      }
    }
  }

  protected openCancel() {
    this.cancelError.set('');
    this.cancelSuccess.set('');
    this.cancelOpen.set(true);
  }

  protected closeCancel() {
    this.cancelOpen.set(false);
    this.cancelError.set('');
  }

  protected async confirmCancel(event: SubmitEvent, orderId: string) {
    event.preventDefault();
    if (this.cancelling() || this.paying()) return;
    this.cancelError.set('');

    await submit(this.cancelForm, async () => {
      this.cancelling.set(true);
      try {
        const updated = await firstValueFrom(this.ordersApi.cancelOrder(orderId, this.cancelModel().reason.trim()));
        this.updatedOrder.set(updated);
        this.cancelOpen.set(false);
        this.cancelModel.set({ reason: '' });
        this.cancelSuccess.set('Order cancelled and reserved inventory has been released.');
      } catch (cause) {
        this.cancelError.set(shopError(cause).message);
      } finally {
        this.cancelling.set(false);
      }
    });
  }
}
