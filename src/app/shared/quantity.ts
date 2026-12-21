import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

export const maxQuantity = 2_147_483_647;

@Component({
  selector: 'shop-quantity',
  imports: [Icon],
  template: `
    <div class="quantity" role="group" [attr.aria-label]="label()">
      <button type="button" class="icon-button" [attr.aria-label]="'Decrease ' + label()" [disabled]="disabled() || value() <= 1"
        (click)="change.emit(value() - 1)"><shop-icon name="minus" /></button>
      <span class="quantity-value" aria-live="polite">{{ value() }}</span>
      <button type="button" class="icon-button" [attr.aria-label]="'Increase ' + label()" [disabled]="disabled() || value() >= max()"
        (click)="change.emit(value() + 1)"><shop-icon name="plus" /></button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Quantity {
  readonly label = input('Quantity');
  readonly value = input.required<number>();
  readonly max = input(maxQuantity);
  readonly disabled = input(false);
  readonly change = output<number>();
}
