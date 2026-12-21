import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { Icon } from './icon';

export function safeImage(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}

@Component({
  selector: 'shop-product-image',
  imports: [Icon],
  template: `
    @if (image(); as source) {
      <img [src]="source" [alt]="alt()" [class.fit-contain]="fit() === 'contain'" [loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null" width="480" height="600" (error)="image.set(null)">
    } @else {
      <div class="image-fallback" [attr.role]="alt() ? 'img' : null" [attr.aria-label]="alt() ? 'Image unavailable for ' + alt() : null">
        <shop-icon name="image" />
      </div>
    }
  `,
  styles: `
    :host { display: block; width: 100%; height: 100%; }
    img, .image-fallback { display: block; width: 100%; height: 100%; }
    img { object-fit: cover; object-position: 50% 18%; }
    img.fit-contain { object-fit: contain; object-position: center; }
    .image-fallback { display: grid; place-items: center; color: var(--text-tertiary); background-color: var(--bg-media); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductImageView {
  readonly url = input<string | null>();
  readonly alt = input('');
  readonly priority = input(false);
  readonly fit = input<'cover' | 'contain'>('cover');
  protected readonly image = linkedSignal(() => safeImage(this.url()));
}
