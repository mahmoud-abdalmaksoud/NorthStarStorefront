import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { shopError } from '../../core/api/http';
import { loadState } from '../../core/api/load-state';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { passwordRules } from './auth-page';

@Component({
  imports: [RouterLink, ReactiveFormsModule, Feedback, Icon],
  template: `
    <section class="container page-space">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a routerLink="/">Home</a><span aria-current="page">Account</span></nav>

      @if (!session.active()) {
        <div class="empty-panel">
          <span class="empty-panel-icon" aria-hidden="true"><shop-icon name="user" /></span>
          <h1>Your account</h1>
          <p>Sign in to view your account, orders, saved items, and shopping bag.</p>
          <a class="button" routerLink="/sign-in">Sign in</a>
        </div>
      } @else {
        <div class="account-header">
          <div>
            <h1>Your account</h1>
            @if (profile(); as result) {
              @switch (result.status) {
                @case ('ready') {
                  <p class="account-email-chip"><shop-icon name="user" /> <span>{{ result.data.email }}</span></p>
                }
                @case ('loading') { <p class="muted">Loading your account…</p> }
                @case ('error') { <shop-feedback [message]="result.error.message" [error]="true" [retryable]="true" (retry)="retry.set(retry() + 1)" /> }
              }
            }
          </div>
          <button type="button" class="button button-outline" [disabled]="busy()" (click)="signOut()">Sign out</button>
        </div>

        <div class="account-portal">
          <nav class="account-links" aria-label="Your shopping">
            <a routerLink="/orders" class="account-tile">
              <span class="account-tile-icon" aria-hidden="true"><shop-icon name="package" /></span>
              <span class="account-tile-copy">
                <span class="account-tile-title">Order history</span>
                <span class="account-tile-desc">Track shipments, view receipts, and manage unpaid orders.</span>
              </span>
            </a>
            <a routerLink="/wishlist" class="account-tile">
              <span class="account-tile-icon" aria-hidden="true"><shop-icon name="heart" /></span>
              <span class="account-tile-copy">
                <span class="account-tile-title">Saved items</span>
                <span class="account-tile-desc">Revisit pieces you bookmarked across the collection.</span>
              </span>
            </a>
            <a routerLink="/cart" class="account-tile">
              <span class="account-tile-icon" aria-hidden="true"><shop-icon name="bag" /></span>
              <span class="account-tile-copy">
                <span class="account-tile-title">Shopping bag</span>
                <span class="account-tile-desc">Review selected sizes, quantities, and proceed to checkout.</span>
              </span>
            </a>
          </nav>

          <div class="account-security">
            <h2>Change password</h2>
            <p class="account-security-intro">Updating your password signs out active sessions so you can sign in again with your new credentials.</p>
            <form class="stack-form" [formGroup]="form" (ngSubmit)="change(currentInput, newInput)" novalidate>
              <label for="current-password">Current password</label>
              <input #currentInput id="current-password" type="password" name="current-password" autocomplete="current-password" formControlName="current"
                [attr.aria-invalid]="form.controls.current.touched && form.controls.current.invalid" aria-describedby="current-help">
              <div id="current-help" class="field-error" aria-live="polite">
                @if (form.controls.current.touched && form.controls.current.invalid) { Enter your current password. }
              </div>

              <label for="new-password">New password</label>
              <input #newInput id="new-password" type="password" name="new-password" autocomplete="new-password" formControlName="next" maxlength="128"
                [attr.aria-invalid]="form.controls.next.touched && form.controls.next.invalid" aria-describedby="new-help new-error">
              <p id="new-help" class="field-help">Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol.</p>
              <div id="new-error" class="field-error" aria-live="polite">
                @if (form.controls.next.touched && form.controls.next.invalid) { Enter a new password between 12 and 128 characters. }
              </div>

              @if (error()) { <shop-feedback [error]="true" [message]="error()" /> }
              <button type="submit" class="button" [disabled]="busy()">Update password</button>
            </form>
          </div>
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Account {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly retry = signal(0);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly profile = toSignal(toObservable(this.retry).pipe(
    switchMap(() => loadState(this.session.profile())),
  ));
  protected readonly form = inject(FormBuilder).nonNullable.group({
    current: ['', Validators.required],
    next: ['', passwordRules],
  });

  protected async change(current: HTMLInputElement, next: HTMLInputElement) {
    if (this.busy()) return;
    this.error.set('');
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      (this.form.controls.current.invalid ? current : next).focus();
      return;
    }
    this.busy.set(true);
    try {
      const values = this.form.getRawValue();
      await this.session.changePassword(values.current, values.next);
      await this.router.navigate(['/sign-in'], { replaceUrl: true, queryParams: { changed: true } });
    } catch (error) {
      const result = shopError(error);
      this.error.set(Object.values(result.fields).flat().join(' ') || result.message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async signOut() {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.session.signOut();
      await this.router.navigateByUrl('/', { replaceUrl: true });
    } catch {
      await this.router.navigate(['/sign-in'], { replaceUrl: true, queryParams: { localSignOut: true } });
    } finally {
      this.busy.set(false);
    }
  }
}
