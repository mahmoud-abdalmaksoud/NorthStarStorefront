import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { CatalogApi } from '../../core/api/catalog';
import { loadState } from '../../core/api/load-state';
import { Feedback } from '../../shared/feedback';
import { ProductRating } from '../../shared/product-rating';

@Component({
  selector: 'shop-product-reviews',
  imports: [DatePipe, Feedback, ProductRating],
  templateUrl: './product-reviews.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductReviews {
  private readonly api = inject(CatalogApi);
  private readonly retryCount = signal(0);
  readonly productId = input.required<string>();
  protected readonly page = linkedSignal({ source: this.productId, computation: () => 1 });
  private readonly request = computed(() => ({
    productId: this.productId(), page: this.page(), retry: this.retryCount(),
  }), {
    equal: (a, b) => a.productId === b.productId && a.page === b.page && a.retry === b.retry,
  });
  protected readonly state = toSignal(toObservable(this.request).pipe(
    switchMap(({ productId, page }) => loadState(this.api.reviews(productId, page, 5))),
  ), { initialValue: { status: 'loading' } as const });

  protected changePage(page: number, heading: HTMLElement) {
    heading.focus();
    this.page.set(page);
  }

  protected retry(heading: HTMLElement) {
    heading.focus();
    this.retryCount.update(count => count + 1);
  }
}
