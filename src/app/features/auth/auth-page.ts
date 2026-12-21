import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { shopError, ShopError } from '../../core/api/http';
import { returnTarget } from '../../core/auth/customer-guard';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { CartAddIntent } from '../cart/cart-store';

export const passwordRules = [
  Validators.required, Validators.minLength(12), Validators.maxLength(128),
];

@Component({
  imports: [ReactiveFormsModule, RouterLink, Feedback, Icon],
  template: `
    <section class="container auth-shell">
      <div class="auth-card">
        <div class="auth-card-header">
          <span class="wordmark-mark" aria-hidden="true"><shop-icon name="star" [filled]="true" /></span>
          <h1>{{ register ? 'Create your account' : 'Sign in' }}</h1>
          <p class="muted">{{ register ? 'Save styles, manage your bag, and track orders across visits.' : 'Access your shopping bag, saved items, and order history.' }}</p>
        </div>

        @if (registered) { <shop-feedback message="Account created. Sign in with your email and password." /> }
        @if (changed) { <shop-feedback message="Password updated. Sign in with your new password." /> }
        @if (localSignOut) { <shop-feedback message="You’re signed out on this device. The server could not confirm sign-out." /> }
        @if (checkoutReturn && !register) { <shop-feedback message="Sign in to check your payment status and view your order." /> }

        <form class="stack-form" [formGroup]="form" (ngSubmit)="submit(email, password)" novalidate>
          <label for="auth-email">Email address</label>
          <input #email id="auth-email" type="email" name="email" autocomplete="username" spellcheck="false"
            placeholder="name@example.com" formControlName="email" maxlength="256"
            [attr.aria-invalid]="invalid('email')" aria-describedby="email-error">
          <div id="email-error" class="field-error" aria-live="polite">
            @if (form.controls.email.touched && form.controls.email.invalid) { Enter a valid email address. }
            @for (issue of failure()?.fields?.['email'] ?? []; track $index) { <span>{{ issue }}</span> }
          </div>

          <label for="auth-password">Password</label>
          <input #password id="auth-password" type="password" name="password"
            [attr.autocomplete]="register ? 'new-password' : 'current-password'" formControlName="password"
            [attr.maxlength]="register ? 128 : null" [attr.aria-invalid]="invalid('password')" aria-describedby="password-help password-error">
          <p id="password-help" class="field-help">
            @if (register) { Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol. }
          </p>
          <div id="password-error" class="field-error" aria-live="polite">
            @if (form.controls.password.touched && form.controls.password.invalid) {
              {{ register ? 'Enter a password between 12 and 128 characters.' : 'Enter your password.' }}
            }
            @for (issue of failure()?.fields?.['password'] ?? []; track $index) { <span>{{ issue }}</span> }
          </div>

          @if (failure(); as result) {
            <shop-feedback [error]="true" [message]="result.status === 401 ? 'The email or password could not be verified.' : result.message" />
          }

          <button class="button button-full" type="submit" [disabled]="busy()">
            {{ busy() ? 'Please wait…' : register ? 'Create account' : 'Sign in' }}
          </button>
        </form>

        <div class="auth-card-footer">
          @if (register) {
            <p>Already have an account? <a class="text-link" routerLink="/sign-in" [queryParams]="{ returnUrl: target }" [info]="cartAdd">Sign in</a></p>
          } @else {
            <p><a class="text-link" routerLink="/forgot-password">Forgot your password?</a></p>
            <p>New to <span translate="no">NorthStar</span>? <a class="text-link" routerLink="/register" [queryParams]="{ returnUrl: target }" [info]="cartAdd">Create an account</a></p>
          }
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly builder = inject(FormBuilder).nonNullable;
  private readonly navigationInfo = this.router.currentNavigation()?.extras.info;
  protected readonly cartAdd = this.navigationInfo instanceof CartAddIntent ? this.navigationInfo : undefined;
  protected readonly register = this.route.snapshot.data['register'] === true;
  protected readonly registered = this.route.snapshot.queryParamMap.get('registered') === 'true';
  protected readonly changed = this.route.snapshot.queryParamMap.get('changed') === 'true';
  protected readonly localSignOut = this.route.snapshot.queryParamMap.get('localSignOut') === 'true';
  protected readonly target = returnTarget(this.route.snapshot.queryParamMap.get('returnUrl'));
  protected readonly checkoutReturn = /^\/checkout\/(?:success|cancel)(?:[?#]|$)/i.test(this.target);
  protected readonly busy = signal(false);
  protected readonly failure = signal<ShopError | null>(null);
  protected readonly form = this.builder.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    password: ['', this.register ? passwordRules : [Validators.required]],
  });

  protected invalid(field: 'email' | 'password') {
    const control = this.form.controls[field];
    return (control.touched && control.invalid) || !!this.failure()?.fields[field]?.length;
  }

  protected async submit(email: HTMLInputElement, password: HTMLInputElement) {
    if (this.busy()) return;
    this.failure.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      (this.form.controls.email.invalid ? email : password).focus();
      return;
    }
    this.busy.set(true);
    try {
      const credentials = this.form.getRawValue();
      if (this.register) {
        await this.session.register(credentials);
        await this.router.navigate(['/sign-in'], {
          replaceUrl: true, queryParams: { registered: true, returnUrl: this.target }, info: this.cartAdd,
        });
      } else {
        await this.session.signIn(credentials);
        await this.router.navigateByUrl(this.target, { replaceUrl: true, info: this.cartAdd });
      }
    } catch (error) {
      const result = shopError(error);
      this.failure.set(result);
      if (result.fields['email']) email.focus();
      else if (result.fields['password']) password.focus();
    } finally {
      this.busy.set(false);
    }
  }
}
