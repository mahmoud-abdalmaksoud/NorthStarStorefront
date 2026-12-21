import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CheckoutSummary, formatVariantLabel } from '../../core/api/orders';
import { Price } from '../../shared/price';
import { ProductImageView } from '../../shared/product-image';

@Component({
  selector: 'shop-checkout-summary',
  imports: [RouterLink, Price, ProductImageView],
  template: `
    <aside class="bag-summary checkout-summary" aria-labelledby="checkout-summary-heading">
      <div class="checkout-summary-head">
        <h2 id="checkout-summary-heading">Order summary</h2>
        <a class="text-link" routerLink="/cart">Edit bag</a>
      </div>

      @if (summary().hasPriceChanges) {
        <p class="checkout-notice" role="status">
          One or more prices updated since you added items to your bag. Totals below reflect current catalog prices.
        </p>
      }

      @if (!summary().canPlaceOrder) {
        <p class="stock-warning" role="alert">
          Some items are unavailable in the requested quantity. Update your bag before placing the order.
        </p>
      }

      <ul class="checkout-items" aria-label="Items in your order">
        @for (item of summary().items; track item.productId + ':' + (item.productVariantId ?? '')) {
          <li class="checkout-item">
            <div class="product-media checkout-thumb">
              <shop-product-image [url]="item.imageUrl" />
            </div>
            <div class="checkout-item-copy">
              <p class="checkout-item-name">{{ item.productName }}</p>
              <p class="muted checkout-item-meta">Qty {{ item.quantity }}@if (variantLabel(item.size, item.color); as label) {<span>, {{ label }}</span>}</p>
              @if (item.priceChanged && item.cartUnitPrice !== null) {
                <p class="muted checkout-item-meta">
                  Price updated from <shop-price [amount]="item.cartUnitPrice" [currency]="summary().currency" />
                </p>
              }
              @if (!item.isAvailable && item.availabilityIssue) {
                <p class="stock-warning checkout-item-meta">{{ item.availabilityIssue }}</p>
              }
            </div>
            <strong class="checkout-item-total"><shop-price [amount]="item.lineTotal" [currency]="summary().currency" /></strong>
          </li>
        }
      </ul>

      <div class="checkout-promo">
        <label for="checkout-coupon">Promo code</label>
        <div class="checkout-promo-row">
          <input id="checkout-coupon" type="text" autocomplete="off" maxlength="64"
            placeholder="Enter code…" [value]="couponDraft()"
            (input)="couponDraftChange.emit($any($event.target).value)"
            [attr.aria-invalid]="!!couponError()" aria-describedby="checkout-coupon-msg">
          <button type="button" class="button button-secondary" [disabled]="refreshing() || submitting()" (click)="applyCoupon.emit()">
            Apply
          </button>
        </div>
        @if (summary().appliedCouponCode; as code) {
          <div class="checkout-coupon-applied">
            <span>Applied: <strong>{{ code }}</strong></span>
            <button type="button" class="text-link" [disabled]="refreshing() || submitting()" (click)="removeCoupon.emit()">Remove</button>
          </div>
        }
        <div id="checkout-coupon-msg" class="field-error" aria-live="polite">{{ couponError() }}</div>
      </div>

      <dl class="checkout-totals">
        <div>
          <dt>Subtotal</dt>
          <dd><shop-price [amount]="summary().subtotal" [currency]="summary().currency" /></dd>
        </div>
        @if (summary().discountAmount > 0) {
          <div class="checkout-discount">
            <dt>Discount @if (summary().appliedCouponCode; as code) { ({{ code }}) }</dt>
            <dd>−<shop-price [amount]="summary().discountAmount" [currency]="summary().currency" /></dd>
          </div>
        }
        <div>
          <dt>{{ summary().shippingMethodName }}</dt>
          <dd>
            @if (summary().shippingCost === 0) { Free } @else { <shop-price [amount]="summary().shippingCost" [currency]="summary().currency" /> }
          </dd>
        </div>
        <div>
          <dt>Estimated tax</dt>
          <dd><shop-price [amount]="summary().taxAmount" [currency]="summary().currency" /></dd>
        </div>
        <div class="checkout-grand-total">
          <dt>Total ({{ summary().currency }})</dt>
          <dd><strong><shop-price [amount]="summary().totalAmount" [currency]="summary().currency" /></strong></dd>
        </div>
      </dl>

      @if (refreshing()) {
        <p class="muted" role="status">Updating totals…</p>
      }
    </aside>
  `,
  styles: `
    .checkout-summary { gap: var(--space-4); }
    .checkout-summary-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
      padding-block-end: var(--space-3);
    }
    .checkout-summary-head h2 { margin: 0; font-size: var(--text-xl); }
    .checkout-notice {
      font-size: var(--text-sm);
      color: var(--status-info-fg);
      background-color: var(--status-info-bg);
      border: 1px solid var(--status-info-border);
      border-radius: var(--radius-sm);
      padding: var(--space-3);
      margin: 0;
    }
    .checkout-items {
      list-style: none;
      margin: 0;
      padding: 0 0 var(--space-4);
      display: grid;
      gap: var(--space-3);
      border-bottom: 1px solid var(--border-subtle);
    }
    .checkout-item {
      display: grid;
      grid-template-columns: var(--space-12) minmax(0, 1fr) auto;
      gap: var(--space-1) var(--space-3);
      align-items: start;
    }
    .checkout-thumb {
      aspect-ratio: 4 / 5;
      border-radius: var(--radius-xs);
      border: 1px solid var(--border-subtle);
    }
    .checkout-item-copy { display: grid; gap: var(--space-1); min-width: 0; }
    .checkout-item-name { margin: 0; font-weight: 600; font-size: var(--text-sm); line-height: 1.35; color: var(--text-primary); }
    .checkout-item-meta { margin: 0; font-size: var(--text-xs); }
    .checkout-item-total { font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
    .checkout-promo {
      display: grid;
      gap: var(--space-2);
      border-bottom: 1px solid var(--border-subtle);
      padding-block-end: var(--space-4);
    }
    .checkout-promo label { font-weight: 600; font-size: var(--text-sm); color: var(--text-primary); }
    .checkout-promo-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--space-2); }
    .checkout-coupon-applied {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-2);
      font-size: var(--text-sm);
      color: var(--status-success-fg);
    }
    .checkout-totals { display: grid; gap: var(--space-2); margin: 0; }
    .checkout-totals > div {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--space-3);
      font-size: var(--text-sm);
    }
    .checkout-totals dt { color: var(--text-secondary); }
    .checkout-totals dd { margin: 0; font-variant-numeric: tabular-nums; color: var(--text-primary); }
    .checkout-discount dt, .checkout-discount dd { color: var(--status-success-fg); }
    .checkout-grand-total {
      border-top: 1px solid var(--border-default);
      padding-block-start: var(--space-3);
      margin-block-start: var(--space-1);
      font-size: var(--text-base);
    }
    .checkout-grand-total dt { color: var(--text-primary); font-weight: 600; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutSummaryPanel {
  readonly summary = input.required<CheckoutSummary>();
  readonly couponDraft = input('');
  readonly couponError = input('');
  readonly refreshing = input(false);
  readonly submitting = input(false);
  readonly couponDraftChange = output<string>();
  readonly applyCoupon = output<void>();
  readonly removeCoupon = output<void>();
  protected readonly variantLabel = formatVariantLabel;
}
