import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { shopError, ShopError } from '../../core/api/http';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';
import { passwordRules } from './auth-page';

@Component({
  imports: [ReactiveFormsModule, RouterLink, Feedback, Icon],
  template: `
    <section class="container auth-shell">
      <div class="auth-card">
        <div class="auth-card-header">
          <span class="wordmark-mark" aria-hidden="true"><shop-icon name="lock" /></span>
          <h1>Reset your password</h1>
          <p class="muted">Enter the verification code sent to your email and choose a new password.</p>
        </div>

        <form class="stack-form" [formGroup]="form" (ngSubmit)="submit(email, code, password)" novalidate>
          <label for="reset-email">Email address</label>
          <input #email id="reset-email" type="email" name="email" autocomplete="username" spellcheck="false"
            placeholder="name@example.com" formControlName="email" maxlength="256"
            [attr.aria-invalid]="invalid('email')" aria-describedby="reset-email-error">
          <div id="reset-email-error" class="field-error" aria-live="polite">
            @if (form.controls.email.touched && form.controls.email.invalid) { Enter a valid email address. }
            @for (issue of failure()?.fields?.['email'] ?? []; track $index) { <span>{{ issue }}</span> }
          </div>

          <label for="reset-code">Verification code</label>
          <input #code id="reset-code" type="text" name="code" autocomplete="one-time-code" spellcheck="false"
            placeholder="Enter code…" formControlName="code" maxlength="128"
            [attr.aria-invalid]="invalid('code')" aria-describedby="reset-code-error">
          <div id="reset-code-error" class="field-error" aria-live="polite">
            @if (form.controls.code.touched && form.controls.code.invalid) { Enter the verification code. }
            @for (issue of failure()?.fields?.['code'] ?? []; track $index) { <span>{{ issue }}</span> }
          </div>

          <label for="reset-password">New password</label>
          <input #password id="reset-password" type="password" name="newPassword" autocomplete="new-password"
            formControlName="newPassword" maxlength="128"
            [attr.aria-invalid]="invalid('newPassword')" aria-describedby="reset-password-help reset-password-error">
          <p id="reset-password-help" class="field-help">Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol.</p>
          <div id="reset-password-error" class="field-error" aria-live="polite">
            @if (form.controls.newPassword.touched && form.controls.newPassword.invalid) { Enter a password between 12 and 128 characters. }
            @for (issue of failure()?.fields?.['newPassword'] ?? []; track $index) { <span>{{ issue }}</span> }
          </div>

          @if (failure(); as result) { <shop-feedback [error]="true" [message]="result.message" /> }
          <button class="button button-full" type="submit" [disabled]="busy()">
            {{ busy() ? 'Updating…' : 'Reset password' }}
          </button>
        </form>

        <div class="auth-card-footer">
          <p><a class="text-link" routerLink="/sign-in">Back to sign in</a></p>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly builder = inject(FormBuilder).nonNullable;
  protected readonly busy = signal(false);
  protected readonly failure = signal<ShopError | null>(null);
  protected readonly form = this.builder.group({
    email: [this.route.snapshot.queryParamMap.get('email') ?? '', [Validators.required, Validators.email, Validators.maxLength(256)]],
    code: [this.route.snapshot.queryParamMap.get('code') ?? '', [Validators.required, Validators.maxLength(128)]],
    newPassword: ['', passwordRules],
  });

  protected invalid(field: 'email' | 'code' | 'newPassword') {
    const control = this.form.controls[field];
    return (control.touched && control.invalid) || !!this.failure()?.fields[field]?.length;
  }

  protected async submit(emailInput: HTMLInputElement, codeInput: HTMLInputElement, passwordInput: HTMLInputElement) {
    if (this.busy()) return;
    this.failure.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      if (this.form.controls.email.invalid) emailInput.focus();
      else if (this.form.controls.code.invalid) codeInput.focus();
      else passwordInput.focus();
      return;
    }
    this.busy.set(true);
    try {
      const value = this.form.getRawValue();
      await this.session.resetPassword({
        email: value.email.trim(),
        code: value.code.trim(),
        newPassword: value.newPassword,
      });
      await this.router.navigate(['/sign-in'], { replaceUrl: true, queryParams: { changed: true } });
    } catch (error) {
      this.failure.set(shopError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
