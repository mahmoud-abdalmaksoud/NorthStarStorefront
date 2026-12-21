import { HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Api } from './http';
import { Page } from './catalog';

export interface CartLine {
  id: string;
  productId: string;
  variantId: string | null;
  productName: string | null;
  productImageUrl: string | null;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  isAvailable: boolean;
  variantSize?: string | null;
  variantColor?: string | null;
}
export interface Cart {
  id: string | null;
  items: CartLine[];
  total: number;
}
interface CartMutation { cartId: string | null; itemId: string | null }
export interface WishlistItem {
  productId: string;
  addedAt: string;
  productName: string | null;
  productImageUrl: string | null;
  isAvailable: boolean;
}
interface Wishlist extends Page<WishlistItem> { id: string | null }
interface WishlistMutation { wishlistId: string | null; productId: string | null }

@Injectable({ providedIn: 'root' })
export class CommerceApi {
  private readonly api = inject(Api);

  cart() { return this.api.get<Cart>('/cart', undefined, true); }

  addCart(productId: string, quantity: number, variantId?: string) {
    return this.api.write<CartMutation>('POST', '/cart/items', { productId, quantity, variantId }, true);
  }

  updateCart(id: string, quantity: number) {
    return this.api.write<CartMutation>('PUT', '/cart/items/' + encodeURIComponent(id), { quantity }, true);
  }

  removeCart(id: string) {
    return this.api.write<CartMutation>('DELETE', '/cart/items/' + encodeURIComponent(id), undefined, true);
  }

  wishlist(page: number) {
    return this.api.get<Wishlist>('/wishlist', new HttpParams().set('page', page).set('pageSize', 50), true);
  }

  addWishlist(productId: string) {
    return this.api.write<WishlistMutation>('POST', '/wishlist/items', { productId }, true);
  }

  removeWishlist(id: string) {
    return this.api.write<WishlistMutation>('DELETE', '/wishlist/items/' + encodeURIComponent(id), undefined, true);
  }
}
