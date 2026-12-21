import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { shopError, ShopError } from '../../core/api/http';
import { Session } from '../../core/auth/session';
import { Feedback } from '../../shared/feedback';
import { Icon } from '../../shared/icon';

@Component({
  imports: [ReactiveFormsModule, RouterLink, Feedback, Icon],
  template: `
    <section class="container auth-shell">
      <div class="auth-card">
        <div class="auth-card-header">
          <span class="wordmark-mark" aria-hidden="true"><shop-icon name="lock" /></span>
          <h1>Forgot your password?</h1>
          <p class="muted">Enter your email address and we’ll send a verification code if an account exists.</p>
        </div>

        @if (sent()) {
          <shop-feedback message="If an account matches that email, a reset code has been sent." />
          <a class="button button-full" routerLink="/reset-password" [queryParams]="{ email: form.controls.email.value }">Enter reset code</a>
        } @else {
          <form class="stack-form" [formGroup]="form" (ngSubmit)="submit(email)" novalidate>
            <label for="forgot-email">Email address</label>
            <input #email id="forgot-email" type="email" name="email" autocomplete="username" spellcheck="false"
              placeholder="name@example.com" formControlName="email" maxlength="256"
              [attr.aria-invalid]="invalid()" aria-describedby="forgot-email-error">
            <div id="forgot-email-error" class="field-error" aria-live="polite">
              @if (form.controls.email.touched && form.controls.email.invalid) { Enter a valid email address. }
              @for (issue of failure()?.fields?.['email'] ?? []; track $index) { <span>{{ issue }}</span> }
            </div>
            @if (failure(); as result) { <shop-feedback [error]="true" [message]="result.message" /> }
            <button class="button button-full" type="submit" [disabled]="busy()">
              {{ busy() ? 'Sending…' : 'Send reset code' }}
            </button>
          </form>
        }

        <div class="auth-card-footer">
          <p><a class="text-link" routerLink="/sign-in">Back to sign in</a></p>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPage {
  private readonly session = inject(Session);
  private readonly builder = inject(FormBuilder).nonNullable;
  protected readonly busy = signal(false);
  protected readonly sent = signal(false);
  protected readonly failure = signal<ShopError | null>(null);
  protected readonly form = this.builder.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
  });

  protected invalid() {
    const control = this.form.controls.email;
    return (control.touched && control.invalid) || !!this.failure()?.fields['email']?.length;
  }

  protected async submit(emailInput: HTMLInputElement) {
    if (this.busy()) return;
    this.failure.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      emailInput.focus();
      return;
    }
    this.busy.set(true);
    try {
      await this.session.forgotPassword(this.form.controls.email.value.trim());
      this.sent.set(true);
    } catch (error) {
      this.failure.set(shopError(error));
    } finally {
      this.busy.set(false);
    }
  }
}
