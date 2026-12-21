import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ORDER_STATUS_LABELS, OrderStatusName, OrderStatusValue, normalizeOrderStatus } from '../../core/api/orders';
import { Icon } from '../../shared/icon';

export type StatusTone = 'neutral' | 'progress' | 'positive' | 'danger';

export const ORDER_STATUS_TONES: Record<OrderStatusName, StatusTone> = {
  PendingPayment: 'neutral',
  Paid: 'progress',
  Processing: 'progress',
  Shipped: 'progress',
  Delivered: 'positive',
  Cancelled: 'danger',
  PaymentFailed: 'danger',
  Refunded: 'neutral',
};

export interface TimelineStep {
  key: OrderStatusName;
  label: string;
  reached: boolean;
  current: boolean;
}

const HAPPY_STEPS: readonly OrderStatusName[] = [
  'PendingPayment',
  'Paid',
  'Processing',
  'Shipped',
  'Delivered',
];

const COD_STEPS: readonly OrderStatusName[] = [
  'PendingPayment',
  'Processing',
  'Shipped',
  'Delivered',
];

export function buildOrderTimeline(status: OrderStatusName, isCod = false): TimelineStep[] {
  const steps = isCod ? COD_STEPS : HAPPY_STEPS;
  const index = steps.indexOf(status);
  if (index === -1) return [];
  return steps.map((key, i) => ({
    key,
    label: isCod && key === 'PendingPayment' ? 'Order placed' : ORDER_STATUS_LABELS[key],
    reached: i <= index,
    current: i === index,
  }));
}

@Component({
  selector: 'shop-order-status',
  imports: [Icon],
  template: `
    <span class="order-badge" [class]="'order-badge order-badge-' + tone()">
      @if (tone() === 'positive') {
        <shop-icon name="check" />
      } @else if (tone() === 'danger') {
        <shop-icon name="close" />
      } @else {
        <span class="order-badge-dot" aria-hidden="true"></span>
      }
      <span>{{ label() }}</span>
    </span>
  `,
  styles: `
    .order-badge {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      padding: var(--space-1) var(--space-3);
      border-radius: var(--radius-pill);
      font-size: var(--text-xs);
      font-weight: 600;
      line-height: 1.3;
      border: 1px solid transparent;
      width: fit-content;
      white-space: nowrap;
    }
    .order-badge shop-icon { --icon-size: var(--icon-size-sm); }
    .order-badge-dot {
      width: var(--space-2);
      height: var(--space-2);
      border-radius: var(--radius-pill);
      background-color: currentColor;
    }
    .order-badge-neutral {
      background-color: var(--bg-subtle);
      color: var(--text-primary);
      border-color: var(--border-default);
    }
    .order-badge-progress {
      background-color: var(--status-info-bg);
      color: var(--status-info-fg);
      border-color: var(--status-info-border);
    }
    .order-badge-positive {
      background-color: var(--status-success-bg);
      color: var(--status-success-fg);
      border-color: var(--status-success-border);
    }
    .order-badge-danger {
      background-color: var(--status-danger-bg);
      color: var(--status-danger-fg);
      border-color: var(--status-danger-border);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderStatusBadge {
  readonly status = input.required<OrderStatusValue>();
  protected readonly normalized = computed(() => normalizeOrderStatus(this.status()));
  protected readonly label = computed(() => ORDER_STATUS_LABELS[this.normalized()]);
  protected readonly tone = computed(() => ORDER_STATUS_TONES[this.normalized()]);
}
