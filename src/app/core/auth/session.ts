import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, firstValueFrom, map, of, shareReplay, tap, throwError } from 'rxjs';
import { Api } from '../api/http';

export interface Credentials { email: string; password: string }
export interface AuthUser { id: string; email: string; roles: string[] }
interface Tokens {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken?: string;
  refreshTokenExpiresAt: string;
}

const SESSION_HINT_KEY = 'ns_session_hint';
const COOKIE_TRANSPORT_HEADERS = {
  'X-Auth-Refresh-Transport': 'cookie',
  'X-Requested-With': 'XMLHttpRequest',
};

@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly tokens = signal<Tokens | null>(null);
  private readonly generation = signal(0);
  private refreshRequest?: Observable<string | null>;
  readonly epoch = this.generation.asReadonly();
  readonly active = computed(() => !!this.tokens());

  async signIn(credentials: Credentials) {
    const tokens = await firstValueFrom(this.api.write<Tokens>(
      'POST', '/auth/login', credentials, false, COOKIE_TRANSPORT_HEADERS,
    ));
    this.refreshRequest = undefined;
    this.generation.update(value => value + 1);
    this.tokens.set(tokens);
    this.setHint(true);
  }

  register(credentials: Credentials) {
    return firstValueFrom(this.api.write<AuthUser>('POST', '/auth/register', credentials));
  }

  forgotPassword(email: string) {
    return firstValueFrom(this.api.write('POST', '/auth/forgot-password', { email }));
  }

  resetPassword(payload: { email: string; code: string; newPassword: string }) {
    return firstValueFrom(this.api.write('POST', '/auth/reset-password', payload));
  }

  profile() {
    return this.api.get<AuthUser>('/auth/me', undefined, true);
  }

  async changePassword(currentPassword: string, newPassword: string) {
    const epoch = this.epoch();
    await firstValueFrom(this.api.write('POST', '/auth/change-password', { currentPassword, newPassword }, true));
    this.end(epoch);
  }

  async signOut() {
    const epoch = this.epoch();
    try {
      await firstValueFrom(this.access());
      const tokens = this.tokens();
      if (tokens && epoch === this.epoch()) {
        await firstValueFrom(this.api.write(
          'POST', '/auth/logout', {}, true, COOKIE_TRANSPORT_HEADERS,
        ));
      }
    } finally {
      this.end(epoch);
    }
  }

  restoreIfHinted(): Promise<boolean> {
    if (!this.hasHint()) return Promise.resolve(false);
    return this.restore();
  }

  async restore(): Promise<boolean> {
    if (!isPlatformBrowser(this.platformId)) return false;
    const current = this.tokens();
    if (current && Date.parse(current.accessTokenExpiresAt) - Date.now() > 15_000) return true;
    try {
      const token = await firstValueFrom(this.refreshSession(this.epoch()));
      return !!token;
    } catch {
      return false;
    }
  }

  access(): Observable<string | null> {
    const tokens = this.tokens();
    if (!tokens) return of(null);
    if (Date.parse(tokens.accessTokenExpiresAt) - Date.now() > 15_000) return of(tokens.accessToken);
    if (Date.parse(tokens.refreshTokenExpiresAt) <= Date.now()) {
      this.end(this.epoch());
      return of(null);
    }
    return this.refreshSession(this.epoch());
  }

  end(epoch: number) {
    this.setHint(false);
    if (epoch !== this.epoch() || !this.tokens()) return;
    this.tokens.set(null);
    this.generation.update(value => value + 1);
    this.refreshRequest = undefined;
  }

  private refreshSession(epoch: number): Observable<string | null> {
    if (this.refreshRequest) return this.refreshRequest;
    const request: Observable<string | null> = this.api.write<Tokens>(
      'POST', '/auth/refresh', {}, false, COOKIE_TRANSPORT_HEADERS,
    ).pipe(
      tap(replacement => {
        if (epoch === this.epoch()) {
          this.tokens.set(replacement);
          this.setHint(true);
        }
      }),
      map(replacement => epoch === this.epoch() ? replacement.accessToken : null),
      catchError(error => {
        // Rotation is one-time. A lost response can leave the previously held token consumed.
        this.end(epoch);
        return error instanceof HttpErrorResponse && error.status === 401 ? of(null) : throwError(() => error);
      }),
      finalize(() => {
        if (this.refreshRequest === request) this.refreshRequest = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.refreshRequest = request;
    return request;
  }

  private hasHint(): boolean {
    if (!isPlatformBrowser(this.platformId)) return false;
    try { return globalThis.localStorage?.getItem(SESSION_HINT_KEY) === '1'; } catch { return false; }
  }

  private setHint(active: boolean) {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (active) globalThis.localStorage?.setItem(SESSION_HINT_KEY, '1');
      else globalThis.localStorage?.removeItem(SESSION_HINT_KEY);
    } catch { /* ignore storage restrictions */ }
  }
}
