import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CommerceApi, WishlistItem } from '../../core/api/commerce';
import { shopError } from '../../core/api/http';
import { Session } from '../../core/auth/session';

@Injectable({ providedIn: 'root' })
export class WishlistStore {
  private readonly api = inject(CommerceApi);
  private readonly session = inject(Session);
  private readonly snapshot = signal<{ epoch: number; items: WishlistItem[] } | null>(null);
  private readonly pending = signal<number | null>(null);
  private readonly feedback = signal<{ epoch: number; message: string; error?: boolean } | null>(null);
  readonly notice = computed(() => {
    const feedback = this.feedback();
    return feedback?.epoch === this.session.epoch() ? feedback : null;
  });
  readonly items = computed(() => {
    const snapshot = this.snapshot();
    return snapshot?.epoch === this.session.epoch() ? snapshot.items : null;
  });
  private readonly members = computed(() => new Set(this.items()?.map(item => item.productId)));
  readonly ready = computed(() => this.items() !== null);
  readonly busy = computed(() => this.pending() === this.session.epoch());

  constructor() {
    effect(() => {
      this.session.epoch();
      if (this.session.active()) untracked(() => void this.load());
      else {
        this.snapshot.set(null);
        this.feedback.set(null);
      }
    });
  }

  contains(id: string) { return this.members().has(id); }
  dismiss() { this.feedback.set(null); }
  load() { return this.run(); }
  toggle(id: string) {
    if (!this.ready()) return Promise.resolve(false);
    return this.run(id);
  }

  private async run(id?: string) {
    if (!this.session.active() || this.busy()) return false;
    const epoch = this.session.epoch();
    this.pending.set(epoch);
    this.feedback.set(null);
    let written = false;
    try {
      const remove = id && this.contains(id);
      if (id) {
        await firstValueFrom(remove ? this.api.removeWishlist(id) : this.api.addWishlist(id));
        written = true;
      }
      if (remove && id) {
        const current = this.snapshot();
        if (current && current.epoch === epoch && epoch === this.session.epoch()) {
          this.snapshot.set({ epoch, items: current.items.filter(item => item.productId !== id) });
          this.feedback.set({ epoch, message: 'Item removed from saved items.' });
        }
        return true;
      }
      const items = new Map<string, WishlistItem>();
      let page = 1;
      let lastPage = 1;
      while (page <= lastPage && epoch === this.session.epoch()) {
        const result = await firstValueFrom(this.api.wishlist(page));
        for (const item of result.items) items.set(item.productId, item);
        if (page === 1) lastPage = Math.ceil(result.totalCount / result.pageSize);
        page++;
      }
      if (epoch !== this.session.epoch()) return false;
      this.snapshot.set({ epoch, items: [...items.values()] });
      if (id) this.feedback.set({ epoch, message: remove ? 'Item removed from saved items.' : 'Item saved.' });
      return true;
    } catch (cause) {
      if (epoch === this.session.epoch()) {
        const error = shopError(cause);
        if (written || error.status === 0) this.snapshot.set(null);
        this.feedback.set({
          epoch, error: true,
          message: written ? 'Saved items changed. Reload the list to see its latest contents.' : error.message,
        });
      }
      return false;
    } finally {
      if (this.pending() === epoch) this.pending.set(null);
    }
  }
}
