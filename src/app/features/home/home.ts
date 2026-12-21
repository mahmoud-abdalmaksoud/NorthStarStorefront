import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map, switchMap } from 'rxjs';
import { CatalogApi } from '../../core/api/catalog';
import { loadState } from '../../core/api/load-state';
import { Feedback, GridSkeleton } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { ProductCard } from '../../shared/product-card';

@Component({
  imports: [RouterLink, Feedback, GridSkeleton, Icon, ProductCard],
  templateUrl: './home.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home {
  private readonly api = inject(CatalogApi);
  protected readonly retryCategories = signal(0);
  protected readonly retryFeatured = signal(0);
  protected readonly retryHighestRated = signal(0);
  protected readonly categories = toSignal(toObservable(this.retryCategories).pipe(
    switchMap(() => loadState(this.api.categories)),
  ));
  protected readonly featured = toSignal(toObservable(this.retryFeatured).pipe(
    switchMap(() => loadState(this.api.browse({ isFeatured: true, pageSize: 4 }))),
  ));
  protected readonly highestRated = toSignal(toObservable(this.retryHighestRated).pipe(
    switchMap(() => loadState(this.api.browse({ sort: 'AverageRating', descending: true, pageSize: 4 }).pipe(
      map(page => page.items.filter(product => product.averageRating > 0)),
    ))),
  ));
}
