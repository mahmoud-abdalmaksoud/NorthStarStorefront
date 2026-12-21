import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'shop-feedback',
  imports: [Icon],
  template: `
    <div class="feedback" [class.feedback-error]="error()" [attr.role]="error() ? 'alert' : 'status'">
      <shop-icon class="feedback-icon" [name]="error() ? 'alertCircle' : 'info'" />
      <div class="feedback-body">
        <p>{{ message() }}</p>
        @if (retryable()) { <button type="button" class="text-link" (click)="retry.emit()">Try again</button> }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Feedback {
  readonly message = input.required<string>();
  readonly error = input(false);
  readonly retryable = input(false);
  readonly retry = output<void>();
}

@Component({
  selector: 'shop-grid-skeleton',
  template: `
    <p class="sr-only" role="status">Loading products…</p>
    <div class="product-grid" aria-hidden="true">
      @for (cell of cells; track cell) {
        <div class="skeleton-card">
          <div class="product-media skeleton"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line-short"></div>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridSkeleton {
  protected readonly cells = [1, 2, 3, 4];
}
