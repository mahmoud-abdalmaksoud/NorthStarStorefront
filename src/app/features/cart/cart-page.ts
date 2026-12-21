import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartLine } from '../../core/api/commerce';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { Price } from '../../shared/price';
import { ProductImageView } from '../../shared/product-image';
import { Quantity } from '../../shared/quantity';
import { CartStore } from './cart-store';

@Component({
  imports: [RouterLink, Feedback, Icon, Price, ProductImageView, Quantity],
  templateUrl: './cart-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CartPage {
  protected readonly session = inject(Session);
  protected readonly cart = inject(CartStore);
  protected readonly confirm = signal<CartLine | null>(null);
  protected readonly hasUnavailableItems = computed(() =>
    this.cart.data()?.items.some(line => !line.isAvailable) ?? false);

  protected variantLabel(line: CartLine) {
    if (line.variantSize && line.variantColor) return `${line.variantSize} / ${line.variantColor}`;
    return line.variantSize ?? line.variantColor ?? 'Selected variant';
  }

  protected async remove(line: CartLine) {
    if (await this.cart.remove(line.id)) this.confirm.set(null);
  }
}
