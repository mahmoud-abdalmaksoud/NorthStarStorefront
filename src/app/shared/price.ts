import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { STOREFRONT } from '../core/config/storefront';

const formatters = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string | null): Intl.NumberFormat {
  const code = currency ? currency.trim().toUpperCase() : '';
  let formatter = formatters.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat(
      STOREFRONT.locale,
      code
        ? { style: 'currency', currency: code, currencyDisplay: 'code' }
        : { minimumFractionDigits: 2, maximumFractionDigits: 2 },
    );
    formatters.set(code, formatter);
  }
  return formatter;
}

@Component({
  selector: 'shop-price',
  template: `
    <span class="money">
      @if (previous() !== null) {
        <span class="sr-only">Current price:</span>
      }
      <span>{{ formatter().format(amount()) }}</span>
      @if (previous(); as value) {
        <span class="sr-only">Previous price:</span><del>{{ formatter().format(value) }}</del>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Price {
  readonly amount = input.required<number>();
  readonly previous = input<number | null>(null);
  readonly currency = input<string | null>(null);
  protected readonly formatter = computed(() => getFormatter(this.currency() ?? STOREFRONT.currency));
}
