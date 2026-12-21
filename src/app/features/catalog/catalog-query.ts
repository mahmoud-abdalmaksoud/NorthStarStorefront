import { ParamMap } from '@angular/router';
import { CatalogQuery, isGuid, Sort } from '../../core/api/catalog';

export const pageSize = 12;

export interface SortOption {
  readonly key: string;
  readonly label: string;
  readonly sort: Sort;
  readonly descending: boolean;
}

export const relevanceSort: SortOption = {
  key: 'relevance',
  label: 'Relevance',
  sort: 'CreatedAt',
  descending: true,
};

export const sorts: readonly SortOption[] = [
  { key: 'newest', label: 'Newest first', sort: 'CreatedAt', descending: true },
  { key: 'name', label: 'Name A to Z', sort: 'Name', descending: false },
  { key: 'price-low', label: 'Base price low to high', sort: 'BasePrice', descending: false },
  { key: 'price-high', label: 'Base price high to low', sort: 'BasePrice', descending: true },
  { key: 'rating', label: 'Highest rated', sort: 'AverageRating', descending: true },
];

export const searchSorts: readonly SortOption[] = [relevanceSort, ...sorts];

function parseOptionalPrice(raw: string | null): number | undefined {
  if (raw === null || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

function resolveSort(params: ParamMap, hasSearch: boolean): SortOption | null {
  const rawSort = params.get('sort')?.trim();
  if (!rawSort) return null;

  const byKey = searchSorts.find(item => item.key === rawSort);
  if (byKey) {
    return byKey.key === 'relevance' && !hasSearch ? null : byKey;
  }

  const descendingParam = params.get('descending');
  const descending = descendingParam === null ? true : descendingParam !== 'false';
  const normalized = rawSort.toLowerCase();
  if (normalized === 'baseprice') {
    return sorts.find(item => item.sort === 'BasePrice' && item.descending === descending) ?? null;
  }
  if (normalized === 'name') {
    return sorts.find(item => item.sort === 'Name') ?? null;
  }
  if (normalized === 'averagerating') {
    return sorts.find(item => item.sort === 'AverageRating') ?? null;
  }
  if (normalized === 'createdat') {
    return sorts.find(item => item.sort === 'CreatedAt') ?? null;
  }
  return null;
}

export function catalogQuery(params: ParamMap) {
  const value = Number(params.get('page'));
  const page = Number.isInteger(value) && value > 0 ? Math.min(value, 21_474_836) : 1;
  const search = (params.get('search') ?? params.get('q'))?.trim().slice(0, 200) || undefined;
  const category = params.get('categoryId') ?? params.get('category');
  const brand = params.get('brandId') ?? params.get('brand');
  const featuredRaw = params.get('isFeatured') ?? params.get('featured');
  const minPrice = parseOptionalPrice(params.get('minPrice'));
  const maxPrice = parseOptionalPrice(params.get('maxPrice'));
  const inStockOnly = params.get('inStockOnly') === 'true' ? true : undefined;
  const color = params.get('color')?.trim().slice(0, 60) || undefined;

  const explicitSort = resolveSort(params, !!search);
  const mode = explicitSort ?? (search ? relevanceSort : sorts[0]);
  const isRelevanceSearch = !!search && mode.key === 'relevance';

  const query: CatalogQuery = {
    page,
    pageSize,
    search,
    categoryId: isGuid(category) ? category : undefined,
    brandId: isGuid(brand) ? brand : undefined,
    isFeatured: featuredRaw === 'true' ? true : undefined,
    minPrice,
    maxPrice,
    inStockOnly,
    color,
    sort: isRelevanceSearch ? undefined : mode.sort,
    descending: isRelevanceSearch ? undefined : mode.descending,
  };

  return { query, sort: mode.key, isRelevanceSearch };
}
