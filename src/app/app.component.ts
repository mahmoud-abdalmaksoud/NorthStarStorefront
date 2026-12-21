import { CSP_NONCE, ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map, pairwise } from 'rxjs';
import { WishlistStore } from './features/wishlist/wishlist-store';
import { Header } from './layout/header';
import { Footer } from './layout/footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],
  template: `
    <a class="skip-link" href="#main-content">Skip to content</a>
    <shop-header />
    <main #mainContent id="main-content" tabindex="-1"><router-outlet /></main>
    <shop-footer />
    <div class="shop-notices">
      @if (wishlist.notice(); as notice) {
        <div class="shop-notice-card" [class.is-error]="notice.error">
          <span class="notice" [class.feedback-error]="notice.error" [attr.role]="notice.error ? 'alert' : 'status'">{{ notice.message }}</span>
          @if (notice.error && !wishlist.ready()) {
            <button class="text-link" type="button" (click)="wishlist.load()">Reload saved items</button>
          }
          @if (wishlist.ready()) {
            <button class="text-link" type="button" (click)="wishlist.dismiss()">Dismiss</button>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.ngCspNonce]': 'nonce' },
})
export class AppComponent {
  protected readonly nonce = inject(CSP_NONCE, { optional: true });
  protected readonly wishlist = inject(WishlistStore);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('mainContent');

  constructor() {
    const injector = inject(Injector);
    inject(Router).events.pipe(
      filter(event => event instanceof NavigationEnd),
      map(event => event.urlAfterRedirects.split(/[?#]/, 1)[0]),
      pairwise(),
      filter(([previous, current]) => previous !== current),
      takeUntilDestroyed(),
    ).subscribe(() => {
      afterNextRender({ write: () => this.main().nativeElement.focus({ preventScroll: true }) }, { injector });
    });
  }
}
