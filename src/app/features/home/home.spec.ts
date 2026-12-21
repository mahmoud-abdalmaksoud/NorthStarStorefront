import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Summary } from '../../core/api/catalog';
import { API_ORIGIN } from '../../core/config/storefront';
import { Home } from './home';

@Component({ template: '<p>Product details stub</p>' })
class ProductStub {}

function makeSummary(overrides: Partial<Summary> & Pick<Summary, 'id' | 'name' | 'sku'>): Summary {
  return {
    basePrice: 150,
    discountPrice: null,
    isActive: true,
    isFeatured: false,
    averageRating: 0,
    version: 'v1',
    brandId: null,
    brandName: 'NorthStar',
    categoryId: null,
    categoryName: 'Outerwear',
    createdAt: '2026-11-01T00:00:00Z',
    deletedAt: null,
    mainImageUrl: 'https://example.com/' + overrides.sku.toLowerCase() + '.jpg',
    isInStock: true,
    ...overrides,
  };
}

describe('Home page product listing optimization', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'products/:id', component: ProductStub }]),
        { provide: API_ORIGIN, useValue: '' },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  it('renders Home product cards from the 2 listing requests with 0 Product Details requests and navigates on click', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    // Loading state renders skeletons before responses arrive.
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelectorAll('shop-grid-skeleton').length).toBe(2);

    // Exactly 1 categories request + 2 product listing requests (Featured & Highest-rated).
    const categoriesReq = http.expectOne('/api/catalog/categories');
    const featuredReq = http.expectOne(req =>
      req.url === '/api/catalog/products' &&
      req.params.get('isFeatured') === 'true' &&
      req.params.get('pageSize') === '4',
    );
    const highestRatedReq = http.expectOne(req =>
      req.url === '/api/catalog/products' &&
      req.params.get('sort') === 'AverageRating' &&
      req.params.get('descending') === 'true' &&
      req.params.get('pageSize') === '4',
    );

    const sharedProduct = makeSummary({
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Field Jacket',
      sku: 'FJ-01',
      isFeatured: true,
      averageRating: 4.8,
      discountPrice: 120,
      mainImageUrl: 'https://example.com/field-jacket.jpg',
    });
    const featuredProducts: Summary[] = [
      sharedProduct,
      makeSummary({ id: '22222222-2222-4222-8222-222222222222', name: 'Wool Coat', sku: 'WC-02', isFeatured: true, mainImageUrl: null, isInStock: false }),
      makeSummary({ id: '33333333-3333-4333-8333-333333333333', name: 'Linen Shirt', sku: 'LS-03', isFeatured: true }),
      makeSummary({ id: '44444444-4444-4444-8444-444444444444', name: 'Cotton Tee', sku: 'CT-04', isFeatured: true }),
    ];
    const highestRatedProducts: Summary[] = [
      sharedProduct,
      makeSummary({ id: '55555555-5555-4555-8555-555555555555', name: 'Rain Parka', sku: 'RP-05', averageRating: 4.5 }),
      makeSummary({ id: '66666666-6666-4666-8666-666666666666', name: 'Knit Sweater', sku: 'KS-06', averageRating: 4.2 }),
      makeSummary({ id: '77777777-7777-4777-8777-777777777777', name: 'Unrated Cap', sku: 'UC-07', averageRating: 0 }),
    ];

    categoriesReq.flush([{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Outerwear', parentCategoryId: null }]);
    featuredReq.flush({ items: featuredProducts, page: 1, pageSize: 4, totalCount: 4 });
    highestRatedReq.flush({ items: highestRatedProducts, page: 1, pageSize: 4, totalCount: 4 });

    await fixture.whenStable();
    fixture.detectChanges();

    // Verify ZERO Product Details requests (/api/catalog/products/{id}) were issued, even for the overlapping product.
    http.expectNone(req => /^\/api\/catalog\/products\/.+/.test(req.url));

    const cards = Array.from(view.querySelectorAll('shop-product-card'));
    // 4 featured + 3 highest-rated (averageRating > 0 filter excludes Unrated Cap).
    expect(cards.length).toBe(7);

    // Verify product images load directly from mainImageUrl and missing images show fallback.
    const images = Array.from(view.querySelectorAll('shop-product-card img'));
    expect(images.length).toBe(6);
    expect(images[0].getAttribute('src')).toBe('https://example.com/field-jacket.jpg');
    expect(view.querySelectorAll('shop-product-card .image-fallback').length).toBe(1);

    // Clicking a product card navigates to the product details route.
    const firstCardLink = cards[0].querySelector('a.card-link') as HTMLAnchorElement;
    expect(firstCardLink.getAttribute('href')).toBe('/products/' + sharedProduct.id);
    firstCardLink.click();
    await fixture.whenStable();
    expect(router.url).toBe('/products/' + sharedProduct.id);
  });

  it('preserves error and retry states without triggering Product Details requests', async () => {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();

    http.expectOne('/api/catalog/categories').flush([]);
    http.expectOne(req => req.url === '/api/catalog/products' && req.params.get('isFeatured') === 'true')
      .flush({}, { status: 503, statusText: 'Service Unavailable' });
    http.expectOne(req => req.url === '/api/catalog/products' && req.params.get('sort') === 'AverageRating')
      .flush({ items: [], page: 1, pageSize: 4, totalCount: 0 });

    await fixture.whenStable();
    fixture.detectChanges();

    const view: HTMLElement = fixture.nativeElement;
    const retryButton = view.querySelector('button') as HTMLButtonElement;
    expect(retryButton).not.toBeNull();
    expect(view.textContent).toContain('temporarily unavailable');

    retryButton.click();
    fixture.detectChanges();

    const retried = http.expectOne(req => req.url === '/api/catalog/products' && req.params.get('isFeatured') === 'true');
    retried.flush({
      items: [makeSummary({ id: '11111111-1111-4111-8111-111111111111', name: 'Recovered Jacket', sku: 'RJ-01', isFeatured: true })],
      page: 1,
      pageSize: 4,
      totalCount: 1,
    });

    await fixture.whenStable();
    fixture.detectChanges();

    http.expectNone(req => /^\/api\/catalog\/products\/.+/.test(req.url));
    expect(view.textContent).toContain('Recovered Jacket');
  });
});
