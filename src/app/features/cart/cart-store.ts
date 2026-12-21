import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { Cart, CommerceApi } from '../../core/api/commerce';
import { shopError } from '../../core/api/http';
import { Session } from '../../core/auth/session';

export class CartAddIntent {
  constructor(
    readonly productId: string,
    readonly quantity: number,
    readonly variantId?: string,
  ) {}
}

@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly api = inject(CommerceApi);
  private readonly session = inject(Session);
  private readonly snapshot = signal<{ epoch: number; cart: Cart } | null>(null);
  private readonly pending = signal<{ epoch: number; write: boolean } | null>(null);
  private readonly failure = signal<{ epoch: number; message: string } | null>(null);
  private readonly uncertainWrite = signal<number | null>(null);
  readonly data = computed(() => {
    const snapshot = this.snapshot();
    return snapshot?.epoch === this.session.epoch() ? snapshot.cart : null;
  });
  readonly count = computed(() => this.data()?.items.reduce((sum, line) => sum + line.quantity, 0) ?? 0);
  readonly busy = computed(() => this.pending()?.epoch === this.session.epoch());
  readonly writing = computed(() => this.busy() && this.pending()?.write === true);
  readonly needsRefresh = computed(() => this.uncertainWrite() === this.session.epoch());
  readonly error = computed(() => {
    const failure = this.failure();
    return failure?.epoch === this.session.epoch() ? failure.message : '';
  });

  constructor() {
    effect(() => {
      this.session.epoch();
      if (this.session.active()) untracked(() => void this.refresh());
      else {
        this.snapshot.set(null);
        this.failure.set(null);
      }
    });
  }

  refresh() { return this.run(); }
  add(productId: string, quantity: number, variantId?: string) {
    return this.run(() => this.api.addCart(productId, quantity, variantId));
  }
  update(id: string, quantity: number) { return this.run(() => this.api.updateCart(id, quantity)); }
  remove(id: string) { return this.run(() => this.api.removeCart(id)); }

  private async run(write?: () => Observable<unknown>) {
    if (!this.session.active() || (write ? this.writing() || this.needsRefresh() : this.busy())) return false;
    const epoch = this.session.epoch();
    const operation = { epoch, write: !!write };
    // A write can supersede a background read. Only the current operation may publish its result.
    this.pending.set(operation);
    const isCurrent = () => this.pending() === operation && this.session.epoch() === epoch;
    this.failure.set(null);
    let written = false;
    try {
      if (write) {
        await firstValueFrom(write());
        written = true;
      }
      if (!isCurrent()) return false;
      const cart = await firstValueFrom(this.api.cart());
      if (!isCurrent()) return false;
      this.snapshot.set({ epoch, cart });
      this.uncertainWrite.set(null);
      return true;
    } catch (cause) {
      if (isCurrent()) {
        const error = shopError(cause);
        const uncertain = !!write && (written || error.status === 0 || error.status >= 500);
        this.failure.set({
          epoch,
          message: uncertain ? 'Refresh your bag to confirm its current contents before making another change.' : error.message,
        });
        if (uncertain) {
          this.snapshot.set(null);
          this.uncertainWrite.set(epoch);
        }
      }
      return false;
    } finally {
      if (this.pending() === operation) this.pending.set(null);
    }
  }
}
