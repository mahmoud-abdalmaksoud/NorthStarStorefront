import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'shop-product-rating',
  imports: [DecimalPipe, Icon],
  template: `<shop-icon name="ratingStar" [filled]="true" /><span>{{ rating() | number:'1.0-2' }} out of 5</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--text-accent);
      font-size: var(--text-xs);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.3;
    }
    shop-icon { --icon-size: var(--icon-size-xs); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductRating {
  readonly rating = input.required<number>();
}
