import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { loadState } from '../../core/api/load-state';
import {
  ORDER_STATUS_LABELS,
  OrderStatusName,
  OrderStatusValue,
  OrderSummary,
  OrdersApi,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  normalizeOrderStatus,
  normalizePaymentMethod,
  normalizePaymentStatus,
} from '../../core/api/orders';
import { Feedback } from '../../shared/feedback';
import { Price } from '../../shared/price';
import { OrderStatusBadge } from './order-status-badge';

const STATUS_FILTERS: readonly { value: OrderStatusName | ''; label: string }[] = [
  { value: '', label: 'All orders' },
  { value: 'PendingPayment', label: ORDER_STATUS_LABELS.PendingPayment },
  { value: 'Paid', label: ORDER_STATUS_LABELS.Paid },
  { value: 'Processing', label: ORDER_STATUS_LABELS.Processing },
  { value: 'Shipped', label: ORDER_STATUS_LABELS.Shipped },
  { value: 'Delivered', label: ORDER_STATUS_LABELS.Delivered },
  { value: 'Cancelled', label: ORDER_STATUS_LABELS.Cancelled },
  { value: 'Refunded', label: ORDER_STATUS_LABELS.Refunded },
];

@Component({
  imports: [RouterLink, DatePipe, Feedback, Price, OrderStatusBadge],
  templateUrl: './orders-page.html',
  styleUrl: './orders-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrdersPage {
  private readonly ordersApi = inject(OrdersApi);
  protected readonly filters = STATUS_FILTERS;
  protected readonly pageSize = 10;
  protected readonly page = signal(1);
  protected readonly statusFilter = signal<OrderStatusName | ''>('');
  protected readonly retry = signal(0);

  private readonly request = computed(() => ({
    page: this.page(),
    status: this.statusFilter() || undefined,
    retry: this.retry(),
  }));

  protected readonly state = toSignal(toObservable(this.request).pipe(
    switchMap(req => loadState(this.ordersApi.orders(req.page, this.pageSize, req.status))),
  ));

  protected readonly totalPages = computed(() => {
    const current = this.state();
    if (!current || current.status !== 'ready') return 1;
    return Math.max(1, Math.ceil(current.data.totalCount / current.data.pageSize));
  });

  protected selectFilter(value: OrderStatusName | '') {
    if (this.statusFilter() === value) return;
    this.statusFilter.set(value);
    this.page.set(1);
  }

  protected goToPage(nextPage: number) {
    if (nextPage < 1 || nextPage > this.totalPages()) return;
    this.page.set(nextPage);
  }

  protected paymentLabel(value: Parameters<typeof normalizePaymentStatus>[0]): string {
    return PAYMENT_STATUS_LABELS[normalizePaymentStatus(value)];
  }

  protected isCod(order: OrderSummary): boolean {
    return normalizePaymentMethod(order.paymentMethod) === 'CashOnDelivery';
  }

  protected paymentMethodLabel(order: OrderSummary): string {
    return PAYMENT_METHOD_LABELS[normalizePaymentMethod(order.paymentMethod)];
  }

  protected isPendingPayment(value: OrderStatusValue): boolean {
    return normalizeOrderStatus(value) === 'PendingPayment';
  }
}
