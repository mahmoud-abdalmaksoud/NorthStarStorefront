import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'ns_theme';
const THEME_COLORS: Record<ThemeMode, string> = {
  light: '#f5f6f8',
  dark: '#0b121e',
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly current = signal<ThemeMode>('light');

  readonly mode = this.current.asReadonly();
  readonly isDark = computed(() => this.current() === 'dark');

  init(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    let stored: string | null = null;
    try {
      stored = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
    } catch {
      stored = null;
    }
    const next: ThemeMode = stored === 'dark' ? 'dark' : 'light';
    this.apply(next, false);
  }

  toggle(): void {
    this.apply(this.current() === 'dark' ? 'light' : 'dark', true);
  }

  private apply(mode: ThemeMode, persist: boolean): void {
    this.current.set(mode);
    if (!isPlatformBrowser(this.platformId)) return;
    const root = this.document.documentElement;
    if (mode === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');

    const meta = this.document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', THEME_COLORS[mode]);

    if (persist) {
      try {
        globalThis.localStorage?.setItem(STORAGE_KEY, mode);
      } catch {
        /* ignore storage restrictions */
      }
    }
  }
}
