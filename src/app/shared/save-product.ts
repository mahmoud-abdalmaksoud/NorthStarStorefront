import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '../core/auth/session';
import { WishlistStore } from '../features/wishlist/wishlist-store';
import { Icon } from './icon';

@Component({
  selector: 'shop-save-product',
  imports: [Icon],
  template: `
    <button type="button" class="icon-button save-button" [attr.aria-label]="'Save ' + name()"
      [attr.aria-pressed]="saved()" [disabled]="wishlist.busy() || (session.active() && !wishlist.ready())"
      (click)="toggle()">
      <shop-icon name="heart" [filled]="saved()" />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SaveProduct {
  readonly productId = input.required<string>();
  readonly name = input.required<string>();
  protected readonly wishlist = inject(WishlistStore);
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected saved() { return this.wishlist.contains(this.productId()); }
  protected toggle() {
    if (!this.session.active()) {
      void this.router.navigate(['/sign-in'], { queryParams: { returnUrl: this.router.url } });
      return;
    }
    void this.wishlist.toggle(this.productId());
  }
}
