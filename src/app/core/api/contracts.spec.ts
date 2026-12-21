import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { describe, beforeEach, afterEach, expect, it } from 'vitest';
import { catalogQuery } from '../../features/catalog/catalog-query';
import { CartStore } from '../../features/cart/cart-store';
import { CartPage } from '../../features/cart/cart-page';
import { CatalogPage } from '../../features/catalog/catalog-page';
import { ProductPage } from '../../features/product/product-page';
import { WishlistStore } from '../../features/wishlist/wishlist-store';
import { bearerInterceptor } from '../auth/bearer';
import { returnTarget } from '../auth/customer-guard';
import { Session } from '../auth/session';
import { API_ORIGIN } from '../config/storefront';
import { CatalogApi } from './catalog';
import { shopError } from './http';

const id = '11111111-1111-4111-8111-111111111111';
const tokens = (age = 60_000, access = 'one') => ({
  accessToken: access,
  accessTokenExpiresAt: new Date(Date.now() + age).toISOString(),
  refreshToken: 'rotation-token',
  refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
});

describe('storefront HTTP contracts', () => {
  let http: HttpTestingController;
  let session: Session;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'shop', component: CatalogPage },
          { path: 'products/:id', component: ProductPage },
        ]),
        provideHttpClient(withInterceptors([bearerInterceptor])), provideHttpClientTesting(),
        { provide: API_ORIGIN, useValue: '' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(Session);
  });
  afterEach(() => http.verify());

  async function signIn(age = 60_000) {
    const login = session.signIn({ email: 'shopper@example.test', password: 'fixture' });
    const auth = http.expectOne('/api/auth/login');
    expect(auth.request.headers.has('Authorization')).toBe(false);
    auth.flush(tokens(age));
    await login;
  }

  it('parses shareable filters, Arabic search, structured constraints, and explicit sort during search', async () => {
    const relevance = catalogQuery(convertToParamMap({ search: ' Something to wear when it rains ', category: id, page: '2' }));
    expect(relevance.isRelevanceSearch).toBe(true);
    const result = firstValueFrom(TestBed.inject(CatalogApi).browse(relevance.query));
    const req = http.expectOne(item => item.url === '/api/catalog/products');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('12');
    expect(req.request.params.get('search')).toBe('Something to wear when it rains');
    expect(req.request.params.get('categoryId')).toBe(id);
    expect(req.request.params.has('sort')).toBe(false);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ items: [], page: 2, pageSize: 12, totalCount: 25 });
    expect((await result).totalCount).toBe(25);

    const arabicSorted = catalogQuery(convertToParamMap({
      q: ' فستان سهرة أنيق ',
      minPrice: '500',
      maxPrice: '2600',
      inStockOnly: 'true',
      color: ' Black ',
      sort: 'price-low',
    }));
    expect(arabicSorted.isRelevanceSearch).toBe(false);
    expect(arabicSorted.query).toMatchObject({
      page: 1,
      search: 'فستان سهرة أنيق',
      minPrice: 500,
      maxPrice: 2600,
      inStockOnly: true,
      color: 'Black',
      sort: 'BasePrice',
      descending: false,
    });

    const sortedResult = firstValueFrom(TestBed.inject(CatalogApi).browse(arabicSorted.query));
    const sortedReq = http.expectOne(item => item.url === '/api/catalog/products');
    expect(sortedReq.request.params.get('search')).toBe('فستان سهرة أنيق');
    expect(sortedReq.request.params.get('maxPrice')).toBe('2600');
    expect(sortedReq.request.params.get('inStockOnly')).toBe('true');
    expect(sortedReq.request.params.get('color')).toBe('Black');
    expect(sortedReq.request.params.get('sort')).toBe('BasePrice');
    expect(sortedReq.request.params.get('descending')).toBe('false');
    sortedReq.flush({ items: [], page: 1, pageSize: 12, totalCount: 0 });
    expect((await sortedResult).totalCount).toBe(0);

    expect(catalogQuery(convertToParamMap({ category: 'invalid', sort: 'BasePrice', descending: 'false', page: '-8' })).query)
      .toMatchObject({ page: 1, sort: 'BasePrice', descending: false, categoryId: undefined });
  });

  it('rotates a near-expiry token once across concurrent protected reads', async () => {
    await signIn(0);
    const one = firstValueFrom(session.profile());
    const two = firstValueFrom(session.profile());
    const refresh = http.expectOne('/api/auth/refresh');
    expect(refresh.request.body).toEqual({});
    expect(refresh.request.headers.get('X-Auth-Refresh-Transport')).toBe('cookie');
    expect(refresh.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    refresh.flush(tokens(60_000, 'replacement'));
    const reads = http.match('/api/auth/me');
    expect(reads).toHaveLength(2);
    for (const read of reads) {
      expect(read.request.headers.get('Authorization')).toBe('Bearer replacement');
      read.flush({ id, email: 'shopper@example.test', roles: ['Customer'] });
    }
    expect((await one).id).toBe((await two).id);
  });

  it('invalidates a rejected session and rejects external return URLs', async () => {
    await signIn();
    const profile = firstValueFrom(session.profile());
    const rejection = expect(profile).rejects.toMatchObject({ status: 401 });
    http.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    await rejection;
    expect(session.active()).toBe(false);
    expect(returnTarget('//outside.test/')).toBe('/account');
    expect(returnTarget('/\\outside.test/')).toBe('/account');
    expect(returnTarget('/shop?q=jacket')).toBe('/shop?q=jacket');
  });

  it('skips startup refresh when anonymous and restores session once when hinted', async () => {
    localStorage.removeItem('ns_session_hint');
    expect(await session.restoreIfHinted()).toBe(false);
    http.expectNone('/api/auth/refresh');

    localStorage.setItem('ns_session_hint', '1');
    const first = session.restoreIfHinted();
    const second = session.restore();
    const req = http.expectOne('/api/auth/refresh');
    expect(req.request.headers.get('X-Auth-Refresh-Transport')).toBe('cookie');
    expect(req.request.headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    req.flush({ accessToken: 'restored', accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(), refreshTokenExpiresAt: new Date(Date.now() + 600_000).toISOString() });
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(session.active()).toBe(true);

    session.end(session.epoch());
    localStorage.setItem('ns_session_hint', '1');
    const failed = session.restoreIfHinted();
    http.expectOne('/api/auth/refresh').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await failed).toBe(false);
    expect(session.active()).toBe(false);
    expect(localStorage.getItem('ns_session_hint')).toBeNull();
  });

  it('keeps the authoritative cart and prevents duplicate writes while refreshing', async () => {
    const store = TestBed.inject(CartStore);
    await signIn();
    TestBed.tick();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await Promise.resolve();
    const add = store.add(id, 2, id);
    expect(await store.add(id, 2, id)).toBe(false);
    const write = http.expectOne('/api/cart/items');
    expect(write.request.body).toMatchObject({ quantity: 2, variantId: id });
    write.flush({ cartId: id, itemId: id });
    await Promise.resolve();
    http.expectOne('/api/cart').flush({ id, items: [{ quantity: 2, subtotal: 300 }], total: 300 });
    expect(await add).toBe(true);
    expect(store.count()).toBe(2);
    expect(store.data()?.total).toBe(300);
    session.end(session.epoch());
    expect(store.count()).toBe(0);
  });

  it('renders cart variant size and color from CartItemDto without extra product requests', async () => {
    await signIn();
    const fixture = TestBed.createComponent(CartPage);
    fixture.detectChanges();
    http.expectOne('/api/cart').flush({
      id,
      items: [{
        id,
        productId: id,
        variantId: id,
        productName: 'Everyday Jacket',
        productImageUrl: null,
        variantSize: 'M',
        variantColor: 'Olive',
        quantity: 1,
        unitPrice: 150,
        subtotal: 150,
        isAvailable: true,
      }],
      total: 150,
    });
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('M / Olive');
    http.expectNone(req => req.url.startsWith('/api/catalog/products/'));
  });

  it('fires a single browse request per filter change in CatalogPage and a single product/reviews request in ProductPage', async () => {
    const router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create('/shop');

    http.expectOne('/api/catalog/categories').flush([]);
    http.expectOne('/api/catalog/brands').flush([]);
    const initialBrowse = http.expectOne(req => req.url === '/api/catalog/products');
    initialBrowse.flush({ items: [], page: 1, pageSize: 12, totalCount: 0 });
    await Promise.resolve();

    await router.navigate(['/shop'], { queryParams: { category: id } });
    harness.detectChanges();
    const filteredBrowse = http.expectOne(req => req.url === '/api/catalog/products' && req.params.get('categoryId') === id);
    filteredBrowse.flush({ items: [], page: 1, pageSize: 12, totalCount: 0 });
    await Promise.resolve();

    await router.navigate(['/products', id]);
    harness.detectChanges();
    const productReq = http.expectOne('/api/catalog/products/' + id);
    productReq.flush({
      id, name: 'Jacket', sku: 'SKU-1', basePrice: 100, discountPrice: null, isActive: true, isFeatured: false,
      averageRating: 4.5, version: 'v1', brandId: null, brandName: null, categoryId: null, categoryName: null,
      createdAt: '2026-01-01T00:00:00Z', deletedAt: null, description: 'Desc', reviewCount: 1, updatedAt: null,
      images: [], variants: [],
    });
    await Promise.resolve();
    harness.detectChanges();
    const reviewsReq = http.expectOne(req => req.url === '/api/catalog/products/' + id + '/reviews');
    reviewsReq.flush({ reviews: { items: [], page: 1, pageSize: 5, totalCount: 0 } });
    await Promise.resolve();
  });

  it('deduplicates in-flight CatalogApi requests, caches responses in browser, and evicts errors', async () => {
    const catalog = TestBed.inject(CatalogApi);
    const first = firstValueFrom(catalog.browse({ isFeatured: true, pageSize: 4 }));
    const second = firstValueFrom(catalog.browse({ isFeatured: true, pageSize: 4 }));
    const req = http.expectOne('/api/catalog/products?isFeatured=true&pageSize=4');
    req.flush({ items: [], page: 1, pageSize: 4, totalCount: 0 });
    expect((await first).totalCount).toBe(0);
    expect((await second).totalCount).toBe(0);

    // Subsequent call within TTL returns cached result with 0 HTTP requests
    expect((await firstValueFrom(catalog.browse({ isFeatured: true, pageSize: 4 }))).totalCount).toBe(0);
    http.expectNone('/api/catalog/products?isFeatured=true&pageSize=4');

    // Error is evicted so retry fires a fresh request
    const failed = firstValueFrom(catalog.product(id)).catch(err => err);
    http.expectOne('/api/catalog/products/' + id).flush({}, { status: 500, statusText: 'Error' });
    await failed;
    const retry = firstValueFrom(catalog.product(id));
    http.expectOne('/api/catalog/products/' + id).flush({ id, name: 'Recovered' });
    expect((await retry).name).toBe('Recovered');
  });

  it('adds an item during the initial cart read and ignores the stale response', async () => {
    const store = TestBed.inject(CartStore);
    await signIn();
    TestBed.tick();
    const initialRead = http.expectOne('/api/cart');
    expect(store.busy()).toBe(true);
    expect(store.writing()).toBe(false);

    const add = store.add(id, 2, id);
    expect(store.writing()).toBe(true);
    http.expectOne('/api/cart/items').flush({ cartId: id, itemId: id });
    await Promise.resolve();
    http.expectOne('/api/cart').flush({ id, items: [{ quantity: 2 }], total: 300 });
    expect(await add).toBe(true);

    initialRead.flush({ id: null, items: [], total: 0 });
    await Promise.resolve();
    expect(store.count()).toBe(2);
    expect(store.busy()).toBe(false);
  });

  it('reads all wishlist pages to maintain product membership', async () => {
    const store = TestBed.inject(WishlistStore);
    await signIn();
    TestBed.tick();
    http.expectOne('/api/wishlist?page=1&pageSize=50').flush({ id, page: 1, pageSize: 50, totalCount: 51, items: [] });
    await Promise.resolve();
    http.expectOne('/api/wishlist?page=2&pageSize=50').flush({ id, page: 2, pageSize: 50, totalCount: 51, items: [{ productId: id }] });
    await Promise.resolve();
    expect(store.contains(id)).toBe(true);
    session.end(session.epoch());
    expect(store.contains(id)).toBe(false);
  });

  it('requires an authoritative read before repeating an uncertain cart mutation', async () => {
    const store = TestBed.inject(CartStore);
    await signIn();
    TestBed.tick();
    http.expectOne('/api/cart').flush({ id: null, items: [], total: 0 });
    await Promise.resolve();
    const add = store.add(id, 2, id);
    http.expectOne('/api/cart/items').flush({ cartId: id, itemId: id });
    await Promise.resolve();
    http.expectOne('/api/cart').flush({}, { status: 503, statusText: 'Unavailable' });
    expect(await add).toBe(false);
    expect(store.needsRefresh()).toBe(true);
    expect(await store.add(id, 2, id)).toBe(false);
    http.expectNone('/api/cart/items');
    const reload = store.refresh();
    http.expectOne('/api/cart').flush({ id, items: [{ quantity: 2 }], total: 300 });
    expect(await reload).toBe(true);
    expect(store.needsRefresh()).toBe(false);
    expect(store.count()).toBe(2);
  });

  it('fetches product autocomplete suggestions from the catalog autocomplete endpoint', async () => {
    const api = TestBed.inject(CatalogApi);
    const pending = firstValueFrom(api.autocomplete('  rain '));
    const req = http.expectOne(item => item.url === '/api/catalog/products/autocomplete');
    expect(req.request.params.toString()).toBe('q=rain&limit=8');
    req.flush([{
      id,
      name: 'Coastal Hooded Rain Jacket',
      sku: 'NS-CLOTH-097',
      basePrice: 2209,
      discountPrice: 1877.65,
      brandName: 'Dune Collective',
      categoryName: 'Outerwear',
      mainImageUrl: null,
    }]);
    const suggestions = await pending;
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].name).toBe('Coastal Hooded Rain Jacket');
  });

  it('maps 429 rate-limit responses cleanly in shopError', () => {
    const err = shopError(new HttpErrorResponse({ status: 429, statusText: 'Too Many Requests' }));
    expect(err.status).toBe(429);
    expect(err.message).toContain('Too many requests');
  });

  it('shows specific stock errors while keeping private server details out of the UI', () => {
    expect(shopError(new HttpErrorResponse({ status: 409, error: {
      errors: [{ code: 'cart.quantity_unavailable', message: 'The requested quantity exceeds the available quantity.' }],
    } })).message).toContain('exceeds');
    const result = shopError(new HttpErrorResponse({ status: 500, error: {
      errors: [{ code: 'private', message: 'Private stack trace', field: 'email' }],
    } }));
    expect(result.message).not.toContain('stack trace');
    expect(Object.keys(result.fields)).toEqual([]);
  });
});
