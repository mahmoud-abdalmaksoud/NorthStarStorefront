import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router, RouterLink } from '@angular/router';
import { catchError, combineLatest, of, switchMap, tap } from 'rxjs';
import { CatalogApi, Page, Summary } from '../../core/api/catalog';
import { loadState } from '../../core/api/load-state';
import { Seo } from '../../core/config/seo';
import { Feedback, GridSkeleton } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { ProductCard } from '../../shared/product-card';
import { catalogQuery, searchSorts, sorts } from './catalog-query';

function parsePriceInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

@Component({
  imports: [RouterLink, Feedback, GridSkeleton, Icon, ProductCard],
  templateUrl: './catalog-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogPage {
  private readonly api = inject(CatalogApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly seo = inject(Seo);
  private readonly params = toSignal(this.route.queryParamMap, { requireSync: true });
  protected readonly mobileFiltersOpen = signal(true);
  protected readonly filters = computed(() => catalogQuery(this.params()), {
    equal: (a, b) =>
      a.sort === b.sort &&
      a.isRelevanceSearch === b.isRelevanceSearch &&
      a.query.page === b.query.page &&
      a.query.pageSize === b.query.pageSize &&
      a.query.search === b.query.search &&
      a.query.brandId === b.query.brandId &&
      a.query.categoryId === b.query.categoryId &&
      a.query.isFeatured === b.query.isFeatured &&
      a.query.minPrice === b.query.minPrice &&
      a.query.maxPrice === b.query.maxPrice &&
      a.query.inStockOnly === b.query.inStockOnly &&
      a.query.color === b.query.color &&
      a.query.sort === b.query.sort &&
      a.query.descending === b.query.descending,
  });
  protected readonly availableSorts = computed(() => (this.filters().query.search ? searchSorts : sorts));
  protected readonly retry = signal(0);
  protected readonly lookupRetry = signal(0);
  protected readonly lastReady = signal<Page<Summary> | null>(null);
  protected readonly categories = toSignal(
    toObservable(this.lookupRetry).pipe(
      switchMap(() => this.api.categories.pipe(catchError(() => of(null)))),
    ),
  );
  protected readonly brands = toSignal(
    toObservable(this.lookupRetry).pipe(
      switchMap(() => this.api.brands.pipe(catchError(() => of(null)))),
    ),
  );
  protected readonly results = toSignal(
    combineLatest([toObservable(this.filters), toObservable(this.retry)]).pipe(
      switchMap(([filters]) =>
        loadState(this.api.browse(filters.query)).pipe(
          tap(state => {
            if (state.status === 'ready') {
              this.lastReady.set(state.data);
            }
          }),
        ),
      ),
    ),
  );
  protected readonly category = computed(() =>
    this.categories()?.find(c => c.id === this.filters().query.categoryId)?.name,
  );
  protected readonly brand = computed(() =>
    this.brands()?.find(b => b.id === this.filters().query.brandId)?.name,
  );
  protected readonly hasActiveFilters = computed(() => {
    const q = this.filters().query;
    return !!(
      q.search ||
      q.categoryId ||
      q.brandId ||
      q.isFeatured ||
      q.minPrice !== undefined ||
      q.maxPrice !== undefined ||
      q.inStockOnly ||
      q.color
    );
  });
  protected readonly heading = computed(() => {
    const query = this.filters().query;
    if (query.search) return 'Search results';
    return this.category() ?? (query.isFeatured ? 'Featured clothing' : 'All clothing');
  });

  constructor() {
    effect(() => {
      const filters = this.filters();
      this.seo.set({
        title: this.heading(),
        description: 'Browse clothing in the NorthStar collection.',
        path: this.router.url,
        private:
          !!filters.query.search ||
          !!filters.query.brandId ||
          filters.query.minPrice !== undefined ||
          filters.query.maxPrice !== undefined ||
          !!filters.query.inStockOnly ||
          !!filters.query.color ||
          (filters.sort !== 'newest' && filters.sort !== 'relevance'),
      });
    });
  }

  protected update(params: Params) {
    const normalized: Params = { ...params, page: null };
    if ('search' in normalized) normalized['q'] = null;
    if ('category' in normalized) normalized['categoryId'] = null;
    if ('brand' in normalized) normalized['brandId'] = null;
    if ('featured' in normalized) normalized['isFeatured'] = null;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: normalized,
      queryParamsHandling: 'merge',
    });
  }

  protected updateSort(sortKey: string) {
    const hasSearch = !!this.filters().query.search;
    if ((hasSearch && sortKey === 'relevance') || (!hasSearch && sortKey === 'newest')) {
      this.update({ sort: null, descending: null });
      return;
    }
    const mode = this.availableSorts().find(item => item.key === sortKey);
    if (!mode) {
      this.update({ sort: null, descending: null });
      return;
    }
    this.update({ sort: mode.key, descending: mode.descending });
  }

  protected applyRefinements(event: Event, minRaw: string, maxRaw: string, colorRaw: string) {
    event.preventDefault();
    const minPrice = parsePriceInput(minRaw);
    const maxPrice = parsePriceInput(maxRaw);
    const color = colorRaw.trim().slice(0, 60) || null;
    this.update({ minPrice, maxPrice, color });
  }

  protected pageParams(page: number | null): Params {
    const { query, sort, isRelevanceSearch } = this.filters();
    const isDefaultSort = isRelevanceSearch || (!query.search && sort === 'newest');
    const mode = this.availableSorts().find(item => item.key === sort);
    return {
      search: query.search ?? null,
      q: null,
      category: query.categoryId ?? null,
      categoryId: null,
      brand: query.brandId ?? null,
      brandId: null,
      featured: query.isFeatured ? true : null,
      isFeatured: null,
      minPrice: query.minPrice ?? null,
      maxPrice: query.maxPrice ?? null,
      inStockOnly: query.inStockOnly ? true : null,
      color: query.color ?? null,
      sort: isDefaultSort ? null : sort,
      descending: isDefaultSort || !mode ? null : mode.descending,
      page: page && page > 1 ? page : null,
    };
  }

  protected pages(total: number, size: number) {
    return Math.max(1, Math.ceil(total / size));
  }
}
