import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { STOREFRONT } from '../core/config/storefront';
import { ThemeService } from '../core/config/theme';
import { Icon } from '../shared/icon';

@Component({
  selector: 'shop-footer',
  imports: [RouterLink, Icon],
  template: `
    <footer class="shop-footer">
      <div class="container">
        <div class="footer-grid">
          <div class="footer-brand">
            <a class="wordmark" routerLink="/" aria-label="NorthStar home">
              <span class="wordmark-mark" aria-hidden="true"><shop-icon name="star" [filled]="true" /></span>
              <span translate="no">NorthStar</span>
            </a>
            <p>Architectural everyday apparel crafted for proportion, movement, and quiet longevity.</p>
          </div>
          <nav aria-label="Footer shop">
            <h2>Shop</h2>
            <a routerLink="/shop">All clothing</a>
            <a routerLink="/shop" [queryParams]="{ featured: true }">Featured</a>
          </nav>
          <nav aria-label="Footer account">
            <h2>Account</h2>
            <a routerLink="/account">Your account</a>
            <a routerLink="/orders">Order history</a>
            <a routerLink="/wishlist">Saved items</a>
            <a routerLink="/cart">Shopping bag</a>
          </nav>
          @for (group of extraLinks; track group.label) {
            @if (group.items.length) {
              <nav [attr.aria-label]="group.label">
                <h2>{{ group.label }}</h2>
                @for (item of group.items; track item.url) { <a [href]="item.url">{{ item.label }}</a> }
              </nav>
            }
          }
        </div>
        <div class="footer-bottom">
          <div class="footer-meta">
            <span>© <span translate="no">NorthStar</span></span>
            @if (currency) {
              <span>Catalog currency: {{ currency }}</span>
            }
          </div>
          <button type="button" class="theme-toggle" [attr.aria-pressed]="theme.isDark()" (click)="theme.toggle()">
            <shop-icon [name]="theme.isDark() ? 'sun' : 'moon'" />
            <span>{{ theme.isDark() ? 'Light mode' : 'Dark mode' }}</span>
          </button>
        </div>
      </div>
    </footer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  protected readonly theme = inject(ThemeService);
  protected readonly currency = STOREFRONT.currency;
  protected readonly extraLinks = [
    { label: 'Customer support', items: STOREFRONT.support },
    { label: 'Policies', items: STOREFRONT.policies },
    { label: 'Social', items: STOREFRONT.social },
  ];
}
