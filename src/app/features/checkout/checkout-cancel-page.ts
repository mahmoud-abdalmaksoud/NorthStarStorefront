import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
import { ShopError, shopError } from '../../core/api/http';
import { OrderDetails, OrdersApi, normalizeOrderStatus } from '../../core/api/orders';
import {
  PAYMENT_LIFECYCLE_LABELS,
  PaymentRecord,
  PaymentsApi,
  normalizePaymentLifecycleStatus,
} from '../../core/api/payments';
import { ExternalRedirectService, isTrustedStripeCheckoutUrl } from '../../core/navigation/external-redirect';
import { Feedback } from '../../shared/feedback';
import { Price } from '../../shared/price';
import { OrderStatusBadge } from '../orders/order-status-badge';

const DEFAULT_CANCEL_REASON = 'Customer cancelled order after leaving Stripe Checkout.';

@Component({
  imports: [RouterLink, DatePipe, Feedback, Price, OrderStatusBadge],
  templateUrl: './checkout-cancel-page.html',
  styleUrl: './checkout-return.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutCancelPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordersApi = inject(OrdersApi);
  private readonly paymentsApi = inject(PaymentsApi);
  private readonly externalRedirect = inject(ExternalRedirectService);

  protected readonly orderId = signal('');
  protected readonly loading = signal(false);
  protected readonly order = signal<OrderDetails | null>(null);
  protected readonly payment = signal<PaymentRecord | null>(null);
  protected readonly loadError = signal<ShopError | null>(null);
  protected readonly actionError = signal('');
  protected readonly resuming = signal(false);
  protected readonly cancelling = signal(false);
  protected readonly cancelledNotice = signal('');

  protected readonly orderStatus = computed(() => {
    const current = this.order();
    return current ? normalizeOrderStatus(current.status) : null;
  });

  protected readonly paymentStatus = computed(() => {
    const current = this.payment();
    return current ? normalizePaymentLifecycleStatus(current.status) : null;
  });

  protected readonly paymentStatusLabel = computed(() => {
    const status = this.paymentStatus();
    return status ? PAYMENT_LIFECYCLE_LABELS[status] : '';
  });

  protected readonly canResumeOrCancel = computed(() => {
    const ordStatus = this.orderStatus();
    const payStatus = this.paymentStatus();
    return ordStatus === 'PendingPayment' && payStatus !== 'Succeeded' && payStatus !== 'Processing';
  });

  protected readonly alreadyPaid = computed(() => {
    const ordStatus = this.orderStatus();
    const payStatus = this.paymentStatus();
    return ordStatus === 'Paid' || ordStatus === 'Processing' || ordStatus === 'Shipped' || ordStatus === 'Delivered' || payStatus === 'Succeeded';
  });

  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.queryParamMap.get('order_id')?.trim() ?? '';
    this.orderId.set(id);
    if (!id || !isPlatformBrowser(this.platformId)) return;
    void this.loadOrderState(id);
  }

  protected async reload(): Promise<void> {
    const id = this.orderId();
    if (!id) return;
    await this.loadOrderState(id);
  }

  private async loadOrderState(orderId: string): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    this.actionError.set('');

    try {
      const result = await firstValueFrom(
        forkJoin({
          order: this.ordersApi.order(orderId),
          payment: this.paymentsApi.orderPayment(orderId).pipe(catchError(() => of(null))),
        }),
      );
      if (this.destroyed) return;
      this.order.set(result.order);
      this.payment.set(result.payment);
    } catch (cause) {
      if (this.destroyed) return;
      const err = shopError(cause);
      if (err.status === 401) {
        void this.router.navigate(['/sign-in'], {
          replaceUrl: true,
          queryParams: { returnUrl: this.router.url },
        });
        return;
      }
      this.loadError.set(err);
    } finally {
      if (!this.destroyed) this.loading.set(false);
    }
  }

  protected async resumePayment(): Promise<void> {
    const current = this.order();
    if (!current || this.resuming() || this.cancelling()) return;

    this.actionError.set('');
    this.resuming.set(true);
    try {
      const initiated = await firstValueFrom(this.paymentsApi.createCheckoutSession(current.id));
      if (this.destroyed) return;

      const checkoutUrl = initiated.checkoutUrl?.trim();
      if (!isTrustedStripeCheckoutUrl(checkoutUrl)) {
        this.actionError.set('We could not verify the Stripe Checkout link. Please try again from your order details.');
        this.resuming.set(false);
        return;
      }

      if (!this.externalRedirect.redirectToStripeCheckout(checkoutUrl)) {
        this.actionError.set('Unable to redirect to Stripe Checkout automatically.');
        this.resuming.set(false);
      }
    } catch (cause) {
      if (this.destroyed) return;
      const err = shopError(cause);
      if (err.status === 401) {
        void this.router.navigate(['/sign-in'], {
          replaceUrl: true,
          queryParams: { returnUrl: this.router.url },
        });
        return;
      }
      this.actionError.set(err.message);
      this.resuming.set(false);
      if (err.code === 'payments.order_not_payable') {
        void this.loadOrderState(current.id);
      }
    }
  }

  protected async cancelOrder(): Promise<void> {
    const current = this.order();
    if (!current || this.cancelling() || this.resuming()) return;

    this.actionError.set('');
    this.cancelling.set(true);
    try {
      const updated = await firstValueFrom(this.ordersApi.cancelOrder(current.id, DEFAULT_CANCEL_REASON));
      if (this.destroyed) return;
      this.order.set(updated);
      this.cancelledNotice.set('Your order has been cancelled and reserved inventory has been released.');
    } catch (cause) {
      if (this.destroyed) return;
      const err = shopError(cause);
      if (err.status === 401) {
        void this.router.navigate(['/sign-in'], {
          replaceUrl: true,
          queryParams: { returnUrl: this.router.url },
        });
        return;
      }
      this.actionError.set(err.message);
      if (err.status === 409) {
        void this.loadOrderState(current.id);
      }
    } finally {
      if (!this.destroyed) this.cancelling.set(false);
    }
  }
}
