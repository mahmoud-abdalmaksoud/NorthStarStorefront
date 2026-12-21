import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { ProductImageView } from '../../shared/product-image';
import { SaveProduct } from '../../shared/save-product';
import { WishlistStore } from './wishlist-store';

@Component({
  imports: [RouterLink, Feedback, Icon, ProductImageView, SaveProduct],
  template: `
    <section class="container page-space">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a routerLink="/">Home</a><span aria-current="page">Saved items</span></nav>
      <div class="page-heading">
        <h1>Saved items</h1>
      </div>
      @if (!session.active()) {
        <div class="empty-panel">
          <span class="empty-panel-icon" aria-hidden="true"><shop-icon name="heart" /></span>
          <h2>Keep track of pieces you like</h2>
          <p>Sign in to add and view saved items.</p>
          <a class="button" routerLink="/sign-in" [queryParams]="{ returnUrl: '/wishlist' }">Sign in</a>
        </div>
      } @else {
        @if (wishlist.notice()?.error && !wishlist.ready()) {
          <shop-feedback message="Reload your saved items to continue." [retryable]="true" (retry)="wishlist.load()" />
        }
        @if (wishlist.items(); as items) {
          @if (items.length) {
            <h2 class="sr-only">Your saved products</h2>
            <div class="product-grid">
              @for (product of items; track product.productId) {
                <article class="product-card">
                  @if (product.isAvailable) {
                    <a class="card-link" [routerLink]="['/products', product.productId]">
                      <div class="product-media"><shop-product-image [url]="product.productImageUrl" /></div>
                      <div class="card-body">
                        <h3>{{ product.productName ?? 'Product' }}</h3>
                      </div>
                    </a>
                  } @else {
                    <div class="product-media">
                      <div class="product-badges">
                        <span class="product-badge product-badge-soldout">Unavailable</span>
                      </div>
                      <shop-product-image [url]="product.productImageUrl" />
                    </div>
                    <div class="card-body">
                      <h3>{{ product.productName ?? 'Unavailable product' }}</h3>
                      <p class="muted">Currently unavailable</p>
                    </div>
                  }
                  <shop-save-product [productId]="product.productId" [name]="product.productName ?? 'product'" />
                </article>
              }
            </div>
          } @else {
            <div class="empty-panel">
              <span class="empty-panel-icon" aria-hidden="true"><shop-icon name="heart" /></span>
              <h2>You haven’t saved any items</h2>
              <p>Tap the heart on a product to save it here.</p>
              <a class="button" routerLink="/shop">Browse clothing</a>
            </div>
          }
        } @else if (!wishlist.notice()?.error) {
          <shop-feedback message="Loading saved items…" />
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WishlistPage {
  protected readonly session = inject(Session);
  protected readonly wishlist = inject(WishlistStore);
}
