import { isPlatformBrowser } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { Api } from './http';

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export interface Brand { id: string; name: string }
export interface Category extends Brand { parentCategoryId: string | null }
export interface ProductBase {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  isActive: boolean;
  isFeatured: boolean;
  averageRating: number;
  version: string;
  brandId: string | null;
  brandName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  createdAt: string;
  deletedAt: string | null;
}
export interface Summary extends ProductBase {
  mainImageUrl: string | null;
  isInStock: boolean;
}
export interface ProductImage {
  id: string;
  imageUrl: string;
  sortOrder: number;
  isMain: boolean;
}
export interface Variant {
  id: string;
  size: string;
  color: string;
  variantSKU: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
  imageIds: string[];
}
export interface Product extends ProductBase {
  description: string;
  reviewCount: number;
  updatedAt: string | null;
  images: ProductImage[];
  variants: Variant[];
}
export interface ProductReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
}
export interface ProductSuggestion {
  id: string;
  name: string;
  sku: string;
  basePrice: number;
  discountPrice: number | null;
  brandName: string | null;
  categoryName: string | null;
  mainImageUrl: string | null;
}
export type ProductCardData = Summary;
export type Sort = 'CreatedAt' | 'Name' | 'SKU' | 'BasePrice' | 'AverageRating';
export interface CatalogQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  brandId?: string;
  categoryId?: string;
  isFeatured?: boolean;
  sort?: Sort;
  descending?: boolean;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  color?: string;
}
export const isGuid = (value: string | null): value is string =>
  !!value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) &&
  value !== '00000000-0000-0000-0000-000000000000';

export function mainImage(product: Product) {
  return product.images.find(image => image.isMain) ?? product.images[0];
}

export function displayPrice(product: ProductBase, variant?: Variant | null) {
  const override = variant?.priceOverride;
  const current = override ?? product.discountPrice ?? product.basePrice;
  return { current, previous: override == null && current < product.basePrice ? product.basePrice : null };
}

@Injectable({ providedIn: 'root' })
export class CatalogApi {
  private readonly api = inject(Api);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ttlMs = 60_000;
  private readonly maxCacheEntries = 100;
  private readonly inFlight = new Map<string, Observable<unknown>>();
  private readonly responseCache = new Map<string, { expiresAt: number; value: unknown }>();

  readonly categories = this.cached('categories', () =>
    this.api.get<Category[]>('/catalog/categories'),
  );
  readonly brands = this.cached('brands', () =>
    this.api.get<Brand[]>('/catalog/brands'),
  );

  browse(query: CatalogQuery) {
    let params = new HttpParams();
    for (const [key, rawValue] of Object.entries(query)) {
      if (rawValue === undefined || rawValue === null) continue;
      if (typeof rawValue === 'string') {
        const trimmed = rawValue.trim();
        if (!trimmed) continue;
        params = params.set(key, trimmed.slice(0, 200));
        continue;
      }
      if (typeof rawValue === 'number' && !Number.isFinite(rawValue)) continue;
      params = params.set(key, String(rawValue));
    }
    return this.cached('browse:' + params.toString(), () =>
      this.api.get<Page<Summary>>('/catalog/products', params),
    );
  }

  autocomplete(query: string, limit = 8) {
    const trimmed = query.trim().slice(0, 200);
    if (!trimmed) return of<ProductSuggestion[]>([]);
    const clampedLimit = Math.min(20, Math.max(1, Math.trunc(limit)));
    const params = new HttpParams().set('q', trimmed).set('limit', clampedLimit);
    return this.cached('autocomplete:' + params.toString(), () =>
      this.api.get<ProductSuggestion[]>('/catalog/products/autocomplete', params),
    );
  }

  product(id: string) {
    return this.cached('product:' + id, () =>
      this.api.get<Product>('/catalog/products/' + encodeURIComponent(id)),
    );
  }

  reviews(id: string, page: number, pageSize: number) {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.cached(`reviews:${id}:${page}:${pageSize}`, () =>
      this.api.get<{ reviews: Page<ProductReview> }>(
        '/catalog/products/' + encodeURIComponent(id) + '/reviews', params,
      ).pipe(map(result => result.reviews)),
    );
  }

  private cached<T>(key: string, factory: () => Observable<T>): Observable<T> {
    if (isPlatformBrowser(this.platformId)) {
      const hit = this.responseCache.get(key);
      if (hit && hit.expiresAt > Date.now()) {
        return of(hit.value as T);
      }
      this.responseCache.delete(key);
    }

    const active = this.inFlight.get(key);
    if (active) return active as Observable<T>;

    const request$ = factory().pipe(
      tap(value => {
        if (isPlatformBrowser(this.platformId)) {
          if (this.responseCache.size >= this.maxCacheEntries) {
            const oldestKey = this.responseCache.keys().next().value;
            if (oldestKey !== undefined) this.responseCache.delete(oldestKey);
          }
          this.responseCache.set(key, { expiresAt: Date.now() + this.ttlMs, value });
        }
      }),
      catchError(error => {
        this.responseCache.delete(key);
        return throwError(() => error);
      }),
      finalize(() => this.inFlight.delete(key)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.inFlight.set(key, request$);
    return request$;
  }
}
