import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Summary, displayPrice } from '../core/api/catalog';
import { ProductCard } from './product-card';
import { Quantity } from './quantity';

const item: Summary = {
  id: '11111111-1111-4111-8111-111111111111', name: 'Canvas jacket', sku: 'CJ',
  basePrice: 200, discountPrice: 150, isActive: true, isFeatured: false, averageRating: 0,
  version: 'test', brandId: null, brandName: null, categoryId: null, categoryName: null,
  createdAt: '2026-11-01T00:00:00Z', deletedAt: null, mainImageUrl: null, isInStock: true,
};

describe('storefront shopping components', () => {
  it('links to the product, shows a discount and renders the image fallback', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    const fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', item);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    expect(view.querySelector('a')?.getAttribute('href')).toBe('/products/' + item.id);
    expect(view.querySelector('del')?.textContent).toContain('200');
    expect(view.querySelector('.image-fallback')).not.toBeNull();
    expect(view.querySelector('button')?.getAttribute('aria-pressed')).toBe('false');
    expect(displayPrice({ ...item, discountPrice: 0 }).current).toBe(0);
  });

  it('renders the mainImageUrl directly from the product listing summary', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient()] });
    const fixture = TestBed.createComponent(ProductCard);
    fixture.componentRef.setInput('product', { ...item, mainImageUrl: 'https://example.com/canvas-jacket.jpg' });
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    const img = view.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('https://example.com/canvas-jacket.jpg');
    expect(view.querySelector('.image-fallback')).toBeNull();
  });

  it('blocks invalid increments and emits the next quantity', async () => {
    const fixture = TestBed.createComponent(Quantity);
    fixture.componentRef.setInput('value', 1);
    fixture.componentRef.setInput('max', 2);
    const onChange = vi.fn();
    fixture.componentInstance.change.subscribe(onChange);
    await fixture.whenStable();
    const view: HTMLElement = fixture.nativeElement;
    const [minus, plus] = view.querySelectorAll('button');
    expect(minus.disabled).toBe(true);
    plus.click();
    expect(onChange).toHaveBeenCalledWith(2);
    fixture.componentRef.setInput('value', 2);
    await fixture.whenStable();
    expect(plus.disabled).toBe(true);
  });
});
