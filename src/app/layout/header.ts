import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, startWith, switchMap } from 'rxjs';
import { CatalogApi, ProductSuggestion } from '../core/api/catalog';
import { Session } from '../core/auth/session';
import { CartStore } from '../features/cart/cart-store';
import { Icon } from '../shared/icon';
import { Price } from '../shared/price';

interface AutocompleteState {
  status: 'idle' | 'loading' | 'ready' | 'rate-limited';
  items: ProductSuggestion[];
}

@Component({
  selector: 'shop-header',
  imports: [Icon, Price, RouterLink, RouterLinkActive],
  template: `
    <header class="masthead" (keydown.escape)="closeOverlays(menuButton)">
      <div class="container masthead-main">
        <button #menuButton class="icon-button mobile-toggle" type="button" (click)="menuOpen.set(!menuOpen())"
          [attr.aria-expanded]="menuOpen()" aria-controls="mobile-navigation" aria-label="Shop menu">
          <shop-icon [name]="menuOpen() ? 'close' : 'menu'" />
        </button>
        <a class="wordmark" routerLink="/" aria-label="NorthStar home">
          <span class="wordmark-mark" aria-hidden="true"><shop-icon name="star" [filled]="true" /></span>
          <span translate="no">NorthStar</span>
        </a>
        <div class="site-search-wrap" (focusout)="handleSearchBlur($event)">
          <form class="site-search" role="search" (submit)="submitSearch($event, searchInput.value)">
            <label class="sr-only" for="site-search">Search products</label>
            <input #searchInput id="site-search" type="search" name="search" dir="auto"
              placeholder="Search styles, color, or SKU…" maxlength="200" autocomplete="off"
              role="combobox" aria-autocomplete="list" aria-controls="search-suggestions" [attr.aria-expanded]="showSuggestions()"
              [attr.aria-activedescendant]="activeDescendantId()"
              [value]="draftQuery()" (input)="onSearchInput(searchInput.value)" (focus)="onSearchFocus()" (keydown)="onSearchKeydown($event, searchInput.value)">
            <button class="icon-button" type="submit" aria-label="Search products"><shop-icon name="search" /></button>
          </form>
          @if (showSuggestions()) {
            @let ac = autocompleteState();
            <ul id="search-suggestions" class="search-suggestions" role="listbox" aria-label="Product suggestions">
              @for (item of ac.items; track item.id; let idx = $index) {
                <li [id]="'search-suggestion-' + idx" role="option" [attr.aria-selected]="activeIndex() === idx">
                  <a class="suggestion-item" [class.is-active]="activeIndex() === idx" [routerLink]="['/products', item.id]" (click)="selectSuggestion()">
                    <span class="suggestion-main">
                      <strong>{{ item.name }}</strong>
                      @if (item.brandName || item.categoryName) {
                        <span class="suggestion-meta">{{ item.brandName }}{{ item.brandName && item.categoryName ? ' / ' : '' }}{{ item.categoryName }}</span>
                      }
                    </span>
                    <span class="suggestion-price"><shop-price [amount]="item.discountPrice ?? item.basePrice" /></span>
                  </a>
                </li>
              }
              @if (ac.status === 'rate-limited') {
                <li class="suggestion-hint" role="status">Suggestions paused briefly. Press Enter to run a full search.</li>
              } @else if (ac.status === 'ready' && ac.items.length === 0) {
                <li class="suggestion-hint">Press Enter for smart semantic search.</li>
              }
              <li [id]="'search-suggestion-' + ac.items.length" class="suggestion-footer" role="option" [attr.aria-selected]="activeIndex() === ac.items.length">
                <button type="button" class="suggestion-all" [class.is-active]="activeIndex() === ac.items.length" (click)="submitSearch($event, draftQuery())">
                  Search all results for “<span dir="auto">{{ draftQuery().trim() }}</span>”
                </button>
              </li>
            </ul>
          }
        </div>
        <nav class="header-actions" aria-label="Account and shopping">
          <a class="icon-button" [routerLink]="session.active() ? '/account' : '/sign-in'" [attr.aria-label]="session.active() ? 'Your account' : 'Sign in'"><shop-icon name="user" /></a>
          <a class="icon-button" routerLink="/wishlist" aria-label="Saved items"><shop-icon name="heart" /></a>
          @let count = cart.count();
          <a class="icon-button bag-link" routerLink="/cart" [attr.aria-label]="'Shopping bag, ' + count + (count === 1 ? ' item' : ' items')">
            <shop-icon name="bag" />
            <span class="bag-count" [class.has-items]="count > 0" aria-hidden="true">{{ count }}</span>
          </a>
        </nav>
      </div>
      <div class="desktop-navigation-bar">
        <nav class="desktop-navigation container" aria-label="Shop">
          <a routerLink="/shop" routerLinkActive="is-current" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Shop all</a>
          <a routerLink="/shop" [queryParams]="{ featured: true }" routerLinkActive="is-current" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">Featured</a>
          @for (category of primaryCategories(); track category.id) {
            <a routerLink="/shop" [queryParams]="{ category: category.id }" routerLinkActive="is-current" [routerLinkActiveOptions]="{ exact: true }" ariaCurrentWhenActive="page">{{ category.name }}</a>
          }
        </nav>
      </div>
      <nav id="mobile-navigation" [hidden]="!menuOpen()" class="mobile-navigation container" aria-label="Mobile shop">
        <a routerLink="/shop">Shop all</a>
        <a routerLink="/shop" [queryParams]="{ featured: true }">Featured</a>
        @for (category of primaryCategories(); track category.id) {
          <a routerLink="/shop" [queryParams]="{ category: category.id }">{{ category.name }}</a>
        }
      </nav>
    </header>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Header {
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogApi);
  protected readonly session = inject(Session);
  protected readonly cart = inject(CartStore);
  protected readonly menuOpen = signal(false);
  protected readonly query = signal('');
  protected readonly draftQuery = signal('');
  protected readonly suggestionsOpen = signal(false);
  protected readonly activeIndex = signal(-1);
  private readonly categories = toSignal(this.catalog.categories.pipe(catchError(() => of([]))), { initialValue: [] });
  protected readonly primaryCategories = computed(() => this.categories().filter(category => !category.parentCategoryId).slice(0, 6));
  private readonly activeAutocompleteTerm = computed(() => {
    if (!this.suggestionsOpen()) return '';
    const trimmed = this.draftQuery().trim().slice(0, 200);
    return trimmed.length >= 2 ? trimmed : '';
  });
  protected readonly autocompleteState = toSignal(
    toObservable(this.activeAutocompleteTerm).pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(term => {
        if (!term) return of<AutocompleteState>({ status: 'idle', items: [] });
        return this.catalog.autocomplete(term, 8).pipe(
          map((items): AutocompleteState => ({ status: 'ready', items })),
          startWith<AutocompleteState>({ status: 'loading', items: [] }),
          catchError(error => {
            const isRateLimited = error instanceof HttpErrorResponse && error.status === 429;
            return of<AutocompleteState>({ status: isRateLimited ? 'rate-limited' : 'ready', items: [] });
          }),
        );
      }),
    ),
    { initialValue: { status: 'idle', items: [] } as AutocompleteState },
  );
  protected readonly suggestions = computed(() => this.autocompleteState().items);
  protected readonly showSuggestions = computed(() =>
    this.suggestionsOpen() &&
    this.draftQuery().trim().length >= 2 &&
    this.autocompleteState().status !== 'idle',
  );
  protected readonly activeDescendantId = computed(() => {
    const idx = this.activeIndex();
    return this.showSuggestions() && idx >= 0 ? `search-suggestion-${idx}` : null;
  });

  constructor() {
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      const url = this.router.parseUrl(this.router.url);
      const q = url.queryParamMap.get('search') ?? url.queryParamMap.get('q') ?? '';
      this.query.set(q);
      this.draftQuery.set(q);
      this.suggestionsOpen.set(false);
      this.activeIndex.set(-1);
      this.menuOpen.set(false);
    });
  }

  protected onSearchInput(value: string) {
    this.draftQuery.set(value);
    this.activeIndex.set(-1);
    this.suggestionsOpen.set(true);
  }

  protected onSearchFocus() {
    this.suggestionsOpen.set(true);
    this.activeIndex.set(-1);
  }

  protected onSearchKeydown(event: KeyboardEvent, currentValue: string) {
    if (!this.showSuggestions()) return;
    const list = this.suggestions();
    const totalOptions = list.length + 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeIndex.set((this.activeIndex() + 1) % totalOptions);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = this.activeIndex();
      this.activeIndex.set(prev <= 0 ? totalOptions - 1 : prev - 1);
    } else if (event.key === 'Enter' && this.activeIndex() >= 0) {
      event.preventDefault();
      const idx = this.activeIndex();
      if (idx < list.length) {
        this.selectSuggestion();
        void this.router.navigate(['/products', list[idx].id]);
      } else {
        this.submitSearch(event, currentValue);
      }
    }
  }

  protected selectSuggestion() {
    this.suggestionsOpen.set(false);
    this.activeIndex.set(-1);
  }

  protected handleSearchBlur(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    const current = event.currentTarget as HTMLElement | null;
    if (!next || !current?.contains(next)) {
      this.suggestionsOpen.set(false);
      this.activeIndex.set(-1);
    }
  }

  protected closeOverlays(trigger: HTMLButtonElement) {
    this.suggestionsOpen.set(false);
    this.activeIndex.set(-1);
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    trigger.focus();
  }

  protected submitSearch(event: Event, search: string) {
    event.preventDefault();
    const trimmed = search.trim().slice(0, 200);
    this.suggestionsOpen.set(false);
    this.activeIndex.set(-1);
    void this.router.navigate(['/shop'], { queryParams: trimmed ? { search: trimmed } : {} });
  }
}
