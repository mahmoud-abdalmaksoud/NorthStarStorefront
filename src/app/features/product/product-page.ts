import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, linkedSignal, signal, untracked, viewChildren } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, map, switchMap, throwError } from 'rxjs';
import { CatalogApi, displayPrice, isGuid, mainImage } from '../../core/api/catalog';
import { loadState } from '../../core/api/load-state';
import { Session } from '../../core/auth/session';
import { Seo } from '../../core/config/seo';
import { STOREFRONT } from '../../core/config/storefront';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { Price } from '../../shared/price';
import { ProductImageView, safeImage } from '../../shared/product-image';
import { ProductRating } from '../../shared/product-rating';
import { maxQuantity, Quantity } from '../../shared/quantity';
import { SaveProduct } from '../../shared/save-product';
import { CartAddIntent, CartStore } from '../cart/cart-store';
import { ProductReviews } from './product-reviews';

@Component({
  imports: [RouterLink, Feedback, Icon, Price, ProductImageView, ProductRating, ProductReviews, Quantity, SaveProduct],
  templateUrl: './product-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductPage {
  private readonly api = inject(CatalogApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(Seo);
  private readonly session = inject(Session);
  private readonly variantOptions = viewChildren<ElementRef<HTMLInputElement>>('variantOption');
  private readonly purchaseOptions = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly cart = inject(CartStore);
  protected readonly retry = signal(0);
  protected readonly state = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('id')), distinctUntilChanged()),
    toObservable(this.retry),
  ]).pipe(
    switchMap(([id]) => {
      return loadState(isGuid(id) ? this.api.product(id) : throwError(() => new HttpErrorResponse({ status: 404 })));
    }),
  ));
  protected readonly product = computed(() => {
    const result = this.state();
    return result?.status === 'ready' ? result.data : null;
  });
  protected readonly variants = computed(() => this.product()?.variants ?? []);
  private readonly availableVariants = computed(() => this.variants().filter(item => item.stockQuantity > 0));
  protected readonly selected = linkedSignal(() => {
    const available = this.availableVariants();
    const variantId = this.purchaseOptions().get('variant');
    return available.find(item => item.id === variantId) ?? (available.length === 1 ? available[0] : null);
  });
  protected readonly image = linkedSignal(() => {
    const product = this.product();
    const chosen = this.selected();
    return product && (product.images.find(image => chosen?.imageIds.includes(image.id)) ?? mainImage(product));
  });
  protected readonly quantity = linkedSignal({
    source: () => ({ variant: this.selected(), product: this.product(), options: this.purchaseOptions() }),
    computation: ({ variant, product, options }, previous): number => {
      if (!product || (product.variants.length && !variant)) return 1;
      if (previous?.source.product === product && previous.source.options === options) return 1;
      if ((variant?.id ?? null) !== options.get('variant')) return 1;
      const quantity = Number(options.get('quantity'));
      return Number.isSafeInteger(quantity) && quantity > 0 ? Math.min(quantity, variant?.stockQuantity ?? maxQuantity) : 1;
    },
  });
  protected readonly limit = computed(() => this.selected()?.stockQuantity ?? maxQuantity);
  protected readonly price = computed(() => {
    const product = this.product();
    return product ? displayPrice(product, this.selected()) : null;
  });
  protected readonly discountPercent = computed(() => {
    const p = this.price();
    if (!p || !p.previous || p.previous <= 0 || p.current >= p.previous) return null;
    const pct = Math.round(((p.previous - p.current) / p.previous) * 100);
    return pct > 0 ? pct : null;
  });
  protected readonly soldOut = computed(() => this.variants().length > 0 && !this.availableVariants().length);
  protected readonly needsVariant = computed(() => this.variants().length > 0 && !this.selected());
  protected readonly addDisabled = computed(() => this.soldOut() || this.cart.writing() || this.cart.needsRefresh());
  protected readonly promptedForVariant = linkedSignal({
    source: () => this.product()?.id,
    computation: () => false,
  });
  protected readonly added = linkedSignal({
    source: () => this.product()?.id,
    computation: () => false,
  });
  protected readonly attempted = linkedSignal({
    source: () => this.product()?.id,
    computation: () => false,
  });
  protected readonly purchaseChanged = linkedSignal({
    source: () => this.product()?.id,
    computation: () => false,
  });

  constructor() {
    effect(() => {
      const result = this.state();
      if (result?.status === 'error') {
        const missing = result.error.status === 404;
        this.seo.status(missing ? 404 : 503);
        this.seo.set({ title: missing ? 'Product not found' : 'Product unavailable', private: true });
      }
      if (result?.status !== 'ready') return;
      const product = result.data;
      const path = '/products/' + product.id;
      const image = safeImage(mainImage(product)?.imageUrl);
      const crumbs = [
        { '@type': 'ListItem', position: 1, name: 'Home', item: this.absolute('/') },
        { '@type': 'ListItem', position: 2, name: 'Shop', item: this.absolute('/shop') },
        { '@type': 'ListItem', position: 3, name: product.name, item: this.absolute(path) },
      ];
      this.seo.set({
        title: product.name,
        description: product.description.trim().slice(0, 160),
        path,
        image: image ?? undefined,
        data: {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Product', name: product.name, sku: product.sku, description: product.description,
              image: image ?? undefined, brand: product.brandName ? { '@type': 'Brand', name: product.brandName } : undefined,
              url: this.absolute(path),
            },
            ...(STOREFRONT.siteOrigin ? [{ '@type': 'BreadcrumbList', itemListElement: crumbs }] : []),
          ],
        },
      });
    });

    const intent = this.router.currentNavigation()?.extras.info;
    if (intent instanceof CartAddIntent) {
      const resume = effect(() => {
        const product = this.product();
        if (!product || this.cart.writing()) return;
        resume.destroy();
        if (product.id !== intent.productId || !this.session.active()) return;
        if (this.needsVariant() || this.selected()?.id !== intent.variantId || this.quantity() !== intent.quantity) {
          this.purchaseChanged.set(true);
          return;
        }
        untracked(() => void this.add());
      });
    }
  }

  protected async add() {
    const product = this.product();
    if (!product || this.addDisabled()) return;
    if (this.needsVariant()) {
      this.promptedForVariant.set(true);
      this.variantOptions().find(option => !option.nativeElement.disabled)?.nativeElement.focus();
      return;
    }
    const variantId = this.selected()?.id;
    const quantity = this.quantity();
    if (!this.session.active()) {
      const returnUrl = this.router.createUrlTree([], {
        relativeTo: this.route,
        queryParamsHandling: 'merge',
        queryParams: { variant: variantId ?? null, quantity: quantity > 1 ? quantity : null },
      }).toString();
      void this.router.navigate(['/sign-in'], {
        queryParams: { returnUrl }, info: new CartAddIntent(product.id, quantity, variantId),
      });
      return;
    }
    this.purchaseChanged.set(false);
    this.added.set(false);
    this.attempted.set(true);
    const added = await this.cart.add(product.id, quantity, variantId);
    if (this.product()?.id === product.id) this.added.set(added);
  }

  private absolute(path: string) {
    return STOREFRONT.siteOrigin ? new URL(path, STOREFRONT.siteOrigin).href : undefined;
  }
}
