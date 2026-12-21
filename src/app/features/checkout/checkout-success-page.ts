import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription, timer } from 'rxjs';
import { ShopError, shopError } from '../../core/api/http';
import { OrderDetails, OrdersApi } from '../../core/api/orders';
import {
  CheckoutSessionStatus,
  PAYMENT_LIFECYCLE_LABELS,
  PaymentsApi,
  normalizePaymentLifecycleStatus,
} from '../../core/api/payments';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { Price } from '../../shared/price';
import { CartStore } from '../cart/cart-store';

export interface PaymentPollConfig {
  intervalMs: number;
  maxAttempts: number;
}

export const PAYMENT_POLL_CONFIG = new InjectionToken<PaymentPollConfig>('PAYMENT_POLL_CONFIG', {
  factory: () => ({ intervalMs: 1800, maxAttempts: 17 }),
});

export type CheckoutSuccessPhase =
  | 'verifying'
  | 'confirmed'
  | 'processing'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'timeout'
  | 'missing'
  | 'error';

@Component({
  imports: [RouterLink, DatePipe, Feedback, Icon, Price],
  templateUrl: './checkout-success-page.html',
  styleUrl: './checkout-return.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutSuccessPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly paymentsApi = inject(PaymentsApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly cart = inject(CartStore);
  private readonly pollConfig = inject(PAYMENT_POLL_CONFIG);

  protected readonly phase = signal<CheckoutSuccessPhase>('verifying');
  protected readonly sessionId = signal('');
  protected readonly resolvedOrderId = signal('');
  protected readonly sessionStatus = signal<CheckoutSessionStatus | null>(null);
  protected readonly order = signal<OrderDetails | null>(null);
  protected readonly failureReason = signal('');
  protected readonly loadError = signal<ShopError | null>(null);

  protected readonly statusLabel = computed(() => {
    const current = this.sessionStatus();
    return current ? PAYMENT_LIFECYCLE_LABELS[normalizePaymentLifecycleStatus(current.status)] : '';
  });

  private activeSub?: Subscription;
  private detailSub?: Subscription;
  private destroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.clearSubscriptions();
    });
  }

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const sessionId = params.get('session_id')?.trim() ?? '';
    const orderId = params.get('order_id')?.trim() ?? '';
    this.sessionId.set(sessionId);
    this.resolvedOrderId.set(orderId);

    if (!sessionId) {
      this.phase.set('missing');
      return;
    }

    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.startPolling(sessionId);
  }

  protected checkAgain(): void {
    const id = this.sessionId();
    if (!id || !isPlatformBrowser(this.platformId)) return;
    this.startPolling(id);
  }

  private startPolling(sessionId: string): void {
    this.clearSubscriptions();
    this.phase.set('verifying');
    this.loadError.set(null);
    this.failureReason.set('');
    this.pollAttempt(sessionId, 1);
  }

  private pollAttempt(sessionId: string, attempt: number): void {
    if (this.destroyed) return;
    this.activeSub?.unsubscribe();
    this.activeSub = this.paymentsApi.sessionStatus(sessionId).subscribe({
      next: status => {
        if (this.destroyed) return;
        this.sessionStatus.set(status);
        if (status.orderId) {
          this.resolvedOrderId.set(status.orderId);
        }

        const lifecycle = normalizePaymentLifecycleStatus(status.status);
        if (status.isConfirmedByWebhook || lifecycle === 'Succeeded' || lifecycle === 'Refunded') {
          this.phase.set('confirmed');
          void this.cart.refresh();
          this.loadOrderDetails(status.orderId);
          return;
        }

        if (lifecycle === 'Processing') {
          this.phase.set('processing');
          void this.cart.refresh();
          this.loadOrderDetails(status.orderId);
          return;
        }

        if (lifecycle === 'Failed' || lifecycle === 'Expired' || lifecycle === 'Cancelled') {
          this.phase.set(lifecycle === 'Expired' ? 'expired' : lifecycle === 'Cancelled' ? 'cancelled' : 'failed');
          this.loadFailureDetails(status.orderId);
          return;
        }

        if (attempt >= this.pollConfig.maxAttempts) {
          this.phase.set('timeout');
          return;
        }

        this.activeSub = timer(this.pollConfig.intervalMs).subscribe(() => {
          this.pollAttempt(sessionId, attempt + 1);
        });
      },
      error: cause => {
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
        this.phase.set('error');
      },
    });
  }

  private loadOrderDetails(orderId: string): void {
    if (!orderId || this.destroyed) return;
    this.detailSub?.unsubscribe();
    this.detailSub = this.ordersApi.order(orderId).subscribe({
      next: details => {
        if (!this.destroyed) this.order.set(details);
      },
      error: () => {
        // Confirmation state is already authoritative from the Payments session endpoint.
      },
    });
  }

  private loadFailureDetails(orderId: string): void {
    if (!orderId || this.destroyed) return;
    this.detailSub?.unsubscribe();
    this.detailSub = this.paymentsApi.orderPayment(orderId).subscribe({
      next: payment => {
        if (!this.destroyed && payment.failureReason) {
          this.failureReason.set(payment.failureReason);
        }
      },
      error: () => {
        // Best-effort failure reason enrichment only.
      },
    });
  }

  private clearSubscriptions(): void {
    this.activeSub?.unsubscribe();
    this.activeSub = undefined;
    this.detailSub?.unsubscribe();
    this.detailSub = undefined;
  }
}
