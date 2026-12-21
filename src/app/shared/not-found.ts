import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from './icon';

@Component({
  imports: [RouterLink, Icon],
  template: `
    <section class="container auth-shell">
      <div class="empty-panel">
        <span class="empty-panel-icon" aria-hidden="true"><shop-icon name="star" [filled]="true" /></span>
        <h1>Page not found</h1>
        <p>The page may have moved or is no longer available. Continue browsing the NorthStar collection.</p>
        <div class="empty-panel-actions">
          <a class="button" routerLink="/shop">Shop the collection</a>
          <a class="button button-outline" routerLink="/">Back to home</a>
        </div>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFound {}
