import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { displayPrice, Summary } from '../core/api/catalog';
import { Price } from './price';
import { ProductImageView } from './product-image';
import { ProductRating } from './product-rating';
import { SaveProduct } from './save-product';

@Component({
  selector: 'shop-product-card',
  imports: [RouterLink, Price, ProductImageView, ProductRating, SaveProduct],
  template: `
    <article class="product-card">
      <a class="card-link" [routerLink]="['/products', product().id]">
        <div class="product-media">
          @if (discountPercent() || !product().isInStock) {
            <div class="product-badges">
              @if (discountPercent(); as pct) {
                <span class="product-badge product-badge-sale">−{{ pct }}%</span>
              }
              @if (!product().isInStock) {
                <span class="product-badge product-badge-soldout">Sold out</span>
              }
            </div>
          }
          <shop-product-image [url]="product().mainImageUrl" />
        </div>
        <div class="card-body">
          @if (product().brandName) { <p class="card-brand">{{ product().brandName }}</p> }
          <h3>{{ product().name }}</h3>
          @if (product().averageRating > 0) { <shop-product-rating [rating]="product().averageRating" /> }
        </div>
      </a>
      <div class="card-footer">
        <shop-price [amount]="price().current" [previous]="price().previous" />
      </div>
      <shop-save-product [productId]="product().id" [name]="product().name" />
    </article>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductCard {
  readonly product = input.required<Summary>();
  protected readonly price = computed(() => displayPrice(this.product()));
  protected readonly discountPercent = computed(() => {
    const { current, previous } = this.price();
    if (!previous || previous <= 0 || current >= previous) return null;
    const pct = Math.round(((previous - current) / previous) * 100);
    return pct > 0 ? pct : null;
  });
}
