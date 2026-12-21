import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ShopError, shopError } from '../../core/api/http';
import {
  CheckoutRequestPayload,
  CheckoutSummary,
  OrderAddress,
  OrderPlacedInfo,
  OrdersApi,
  PaymentMethodApiValue,
} from '../../core/api/orders';
import { ExternalRedirectService, isTrustedStripeCheckoutUrl } from '../../core/navigation/external-redirect';
import { Feedback } from '../../shared/feedback';
import { Price } from '../../shared/price';
import { CartStore } from '../cart/cart-store';
import { CheckoutSummaryPanel } from './checkout-summary-panel';

interface AddressDraft {
  recipientName: string;
  line1: string;
  line2: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  country: string;
  phone: string;
}

interface CheckoutFormModel {
  shipping: AddressDraft;
  differentBilling: boolean;
  billing: AddressDraft;
  shippingMethodCode: string;
  paymentMethod: PaymentMethodApiValue;
}

interface PaymentMethodOption {
  value: PaymentMethodApiValue;
  title: string;
  badge: string;
  description: string;
}

const PAYMENT_METHOD_OPTIONS: readonly PaymentMethodOption[] = [
  {
    value: 'stripe',
    title: 'Stripe',
    badge: 'Online Payment',
    description: 'Pay securely online via Stripe Checkout.',
  },
  {
    value: 'cashOnDelivery',
    title: 'Cash on Delivery',
    badge: 'Pay on Arrival',
    description: 'Pay in cash when your order arrives. No online payment required at checkout.',
  },
];

const emptyAddress = (): AddressDraft => ({
  recipientName: '',
  line1: '',
  line2: '',
  city: '',
  stateOrProvince: '',
  postalCode: '',
  country: '',
  phone: '',
});

function toApiAddress(draft: AddressDraft): OrderAddress {
  return {
    recipientName: draft.recipientName.trim(),
    line1: draft.line1.trim(),
    line2: draft.line2.trim() || null,
    city: draft.city.trim(),
    stateOrProvince: draft.stateOrProvince.trim() || null,
    postalCode: draft.postalCode.trim(),
    country: draft.country.trim(),
    phone: draft.phone.trim() || null,
  };
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'chk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
}

@Component({
  imports: [RouterLink, FormField, Feedback, Price, CheckoutSummaryPanel],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckoutPage implements OnInit {
  private readonly ordersApi = inject(OrdersApi);
  private readonly cart = inject(CartStore);
  private readonly router = inject(Router);
  private readonly externalRedirect = inject(ExternalRedirectService);

  protected readonly paymentMethodOptions = PAYMENT_METHOD_OPTIONS;

  protected readonly model = signal<CheckoutFormModel>({
    shipping: emptyAddress(),
    differentBilling: false,
    billing: emptyAddress(),
    shippingMethodCode: 'standard',
    paymentMethod: 'stripe',
  });

  protected readonly checkoutForm = form(this.model, p => {
    required(p.shipping.recipientName, { message: 'Enter the recipient name.' });
    maxLength(p.shipping.recipientName, 150, { message: 'Recipient name must be 150 characters or fewer.' });
    required(p.shipping.line1, { message: 'Enter a street address.' });
    maxLength(p.shipping.line1, 200, { message: 'Street address must be 200 characters or fewer.' });
    maxLength(p.shipping.line2, 200, { message: 'Address line 2 must be 200 characters or fewer.' });
    required(p.shipping.city, { message: 'Enter a city.' });
    maxLength(p.shipping.city, 100, { message: 'City must be 100 characters or fewer.' });
    maxLength(p.shipping.stateOrProvince, 100, { message: 'State or province must be 100 characters or fewer.' });
    required(p.shipping.postalCode, { message: 'Enter a postal code.' });
    maxLength(p.shipping.postalCode, 32, { message: 'Postal code must be 32 characters or fewer.' });
    required(p.shipping.country, { message: 'Enter a country.' });
    maxLength(p.shipping.country, 100, { message: 'Country must be 100 characters or fewer.' });
    maxLength(p.shipping.phone, 32, { message: 'Phone number must be 32 characters or fewer.' });

    const billingRequired = ({ valueOf }: { valueOf: <T>(path: any) => T }) => valueOf<boolean>(p.differentBilling);
    required(p.billing.recipientName, { when: billingRequired, message: 'Enter the billing recipient name.' });
    maxLength(p.billing.recipientName, 150, { message: 'Billing recipient name must be 150 characters or fewer.' });
    required(p.billing.line1, { when: billingRequired, message: 'Enter a billing street address.' });
    maxLength(p.billing.line1, 200, { message: 'Billing street address must be 200 characters or fewer.' });
    maxLength(p.billing.line2, 200, { message: 'Billing address line 2 must be 200 characters or fewer.' });
    required(p.billing.city, { when: billingRequired, message: 'Enter a billing city.' });
    maxLength(p.billing.city, 100, { message: 'Billing city must be 100 characters or fewer.' });
    maxLength(p.billing.stateOrProvince, 100, { message: 'Billing state must be 100 characters or fewer.' });
    required(p.billing.postalCode, { when: billingRequired, message: 'Enter a billing postal code.' });
    maxLength(p.billing.postalCode, 32, { message: 'Billing postal code must be 32 characters or fewer.' });
    required(p.billing.country, { when: billingRequired, message: 'Enter a billing country.' });
    maxLength(p.billing.country, 100, { message: 'Billing country must be 100 characters or fewer.' });
    maxLength(p.billing.phone, 32, { message: 'Billing phone must be 32 characters or fewer.' });

    required(p.shippingMethodCode, { message: 'Select a shipping method.' });
    required(p.paymentMethod, { message: 'Select a payment method.' });
  });

  protected readonly summary = signal<CheckoutSummary | null>(null);
  protected readonly loading = signal(true);
  protected readonly refreshing = signal(false);
  protected readonly submitting = signal(false);
  protected readonly redirecting = signal(false);
  protected readonly fallbackOrderId = signal<string | null>(null);
  protected readonly loadError = signal<ShopError | null>(null);
  protected readonly submitError = signal<ShopError | null>(null);
  protected readonly couponDraft = signal('');
  protected readonly appliedCoupon = signal<string | null>(null);
  protected readonly couponError = signal('');
  protected readonly isEmptyCart = computed(() => this.loadError()?.code === 'orders.empty_cart');
  protected readonly isCodSelected = computed(() => this.model().paymentMethod === 'cashOnDelivery');

  private idempotencySignature = '';
  private idempotencyKey = '';

  ngOnInit(): void {
    void this.loadSummary(true);
  }

  protected async loadSummary(initial = false) {
    if (initial) {
      this.loading.set(true);
      this.loadError.set(null);
    } else {
      this.refreshing.set(true);
    }

    const current = this.model();
    try {
      const data = await firstValueFrom(this.ordersApi.checkoutSummary({
        shippingMethodCode: initial ? undefined : current.shippingMethodCode,
        couponCode: this.appliedCoupon() ?? undefined,
        country: current.shipping.country || undefined,
        state: current.shipping.stateOrProvince || undefined,
      }));
      this.summary.set(data);
      this.loadError.set(null);
      if (data.shippingMethodCode !== current.shippingMethodCode) {
        this.model.update(m => ({ ...m, shippingMethodCode: data.shippingMethodCode }));
      }
      this.appliedCoupon.set(data.appliedCouponCode);
    } catch (cause) {
      const err = shopError(cause);
      if (initial || err.code === 'orders.empty_cart') {
        this.summary.set(null);
        this.loadError.set(err);
      } else {
        this.submitError.set(err);
      }
    } finally {
      this.loading.set(false);
      this.refreshing.set(false);
    }
  }

  protected onShippingMethodSelected(code: string) {
    this.model.update(m => ({ ...m, shippingMethodCode: code }));
    this.submitError.set(null);
    void this.loadSummary(false);
  }

  protected onPaymentMethodSelected(method: PaymentMethodApiValue) {
    if (method !== 'stripe' && method !== 'cashOnDelivery') return;
    this.model.update(m => ({ ...m, paymentMethod: method }));
    this.submitError.set(null);
  }

  protected async applyCoupon() {
    const code = this.couponDraft().trim();
    this.couponError.set('');
    this.submitError.set(null);
    if (!code) {
      this.couponError.set('Enter a promo code to apply.');
      return;
    }

    this.refreshing.set(true);
    const current = this.model();
    try {
      const data = await firstValueFrom(this.ordersApi.checkoutSummary({
        shippingMethodCode: current.shippingMethodCode,
        couponCode: code,
        country: current.shipping.country || undefined,
        state: current.shipping.stateOrProvince || undefined,
      }));
      this.summary.set(data);
      this.appliedCoupon.set(data.appliedCouponCode);
      this.couponDraft.set(data.appliedCouponCode ?? code.toUpperCase());
    } catch (cause) {
      this.couponError.set(shopError(cause).message);
    } finally {
      this.refreshing.set(false);
    }
  }

  protected removeCoupon() {
    this.appliedCoupon.set(null);
    this.couponDraft.set('');
    this.couponError.set('');
    void this.loadSummary(false);
  }

  protected fieldErrors(fieldKey: string): string[] {
    return this.submitError()?.fields[fieldKey] ?? [];
  }

  protected async placeOrder(event: SubmitEvent) {
    event.preventDefault();
    if (this.submitting() || this.redirecting() || this.refreshing()) return;

    const currentSummary = this.summary();
    if (!currentSummary || !currentSummary.canPlaceOrder) return;

    this.submitError.set(null);
    this.fallbackOrderId.set(null);
    await submit(this.checkoutForm, async () => {
      this.submitting.set(true);
      try {
        const current = this.model();
        const paymentMethod: PaymentMethodApiValue =
          current.paymentMethod === 'cashOnDelivery' ? 'cashOnDelivery' : 'stripe';
        const payload: CheckoutRequestPayload = {
          shippingAddress: toApiAddress(current.shipping),
          billingAddress: current.differentBilling ? toApiAddress(current.billing) : null,
          shippingMethodCode: current.shippingMethodCode,
          couponCode: this.appliedCoupon(),
          expectedTotal: currentSummary.totalAmount,
          paymentMethod,
        };

        // Re-validate authoritatively on the server before creating the order & reserving stock.
        const validation = await firstValueFrom(this.ordersApi.validateCheckout(payload));
        this.summary.set(validation.summary);

        const validatedPayload: CheckoutRequestPayload = {
          ...payload,
          couponCode: validation.summary.appliedCouponCode,
          expectedTotal: validation.summary.totalAmount,
        };

        const signature = JSON.stringify(validatedPayload);
        if (signature !== this.idempotencySignature || !this.idempotencyKey) {
          this.idempotencySignature = signature;
          this.idempotencyKey = generateIdempotencyKey();
        }

        const placed = await firstValueFrom(this.ordersApi.placeOrder(validatedPayload, this.idempotencyKey));
        this.idempotencySignature = '';
        this.idempotencyKey = '';

        const checkoutUrl = paymentMethod === 'stripe' ? placed.payment.checkoutUrl?.trim() : '';
        if (checkoutUrl) {
          if (!isTrustedStripeCheckoutUrl(checkoutUrl)) {
            void this.cart.refresh();
            this.fallbackOrderId.set(placed.order.id);
            this.submitError.set({
              status: 0,
              code: 'payments.untrusted_redirect',
              message: 'We could not verify the Stripe payment link. Open your order to retry payment.',
              fields: {},
            });
            return;
          }

          this.redirecting.set(true);
          if (this.externalRedirect.redirectToStripeCheckout(checkoutUrl)) {
            return;
          }

          this.redirecting.set(false);
          void this.cart.refresh();
          this.fallbackOrderId.set(placed.order.id);
          this.submitError.set({
            status: 0,
            code: 'payments.redirect_unavailable',
            message: 'Unable to open Stripe Checkout automatically. Open your order to continue payment.',
            fields: {},
          });
          return;
        }

        void this.cart.refresh();
        await this.router.navigate(['/orders', placed.order.id], {
          replaceUrl: true,
          info: new OrderPlacedInfo(placed.payment),
        });
      } catch (cause) {
        const err = shopError(cause);
        this.submitError.set(err);
        if (err.code === 'orders.price_changed' || err.code === 'orders.insufficient_stock' || err.code === 'orders.product_unavailable') {
          this.idempotencySignature = '';
          this.idempotencyKey = '';
          void this.loadSummary(false);
        } else if (err.code === 'orders.empty_cart') {
          this.summary.set(null);
          this.loadError.set(err);
        } else if (err.code === 'orders.idempotency_key_mismatch') {
          this.idempotencySignature = '';
          this.idempotencyKey = '';
        }
      } finally {
        if (!this.redirecting()) {
          this.submitting.set(false);
        }
      }
    });
  }
}
