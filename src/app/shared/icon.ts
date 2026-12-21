import { ChangeDetectionStrategy, Component, input } from '@angular/core';

const paths = {
  search: 'M21 21l-4.35-4.35M18.5 11a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z',
  user: 'M20 21a8 8 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  bag: 'M5 7h14l1.6 13.5H3.4L5 7ZM9 9V6a3 3 0 1 1 6 0v3',
  heart: 'M20.8 8.6c0 3.7-4.6 6.9-8.8 10.4-4.2-3.5-8.8-6.7-8.8-10.4a4.6 4.6 0 0 1 8.8-1.9 4.6 4.6 0 0 1 8.8 1.9Z',
  menu: 'M3 6h18M3 12h18M3 18h18',
  close: 'm6 6 12 12M18 6 6 18',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 8h.01',
  check: 'm5 12.5 4.2 4.2L19 7',
  star: 'M12 2.2l2.3 7.5L21.8 12l-7.5 2.3L12 21.8l-2.3-7.5L2.2 12l7.5-2.3L12 2.2Z',
  ratingStar: 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4 6.2 20.5l1.1-6.5-4.7-4.6 6.5-.9L12 2.6Z',
  alertCircle: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 8v4.5M12 16h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  sliders: 'M4 6h16M7 6v0M4 12h16M16 12v0M4 18h16M10 18v0M7 4v4M16 10v4M10 16v4',
  shield: 'M12 3l7 3v5.5c0 4.6-3 8.1-7 9.5-4-1.4-7-4.9-7-9.5V6l7-3ZM9.5 12l1.8 1.8 3.7-3.8',
  truck: 'M3 6h11v10H3zM14 9h4l3 3v4h-7V9ZM7.5 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17.5 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  package: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3ZM12 12l8-4.5M12 12v9M12 12L4 7.5',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41',
  moon: 'M20.2 14.8A8.5 8.5 0 0 1 9.2 3.8a8.5 8.5 0 1 0 11 11Z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  chevronRight: 'm9 6 6 6-6 6',
  chevronDown: 'm6 9 6 6 6-6',
} as const;

export type IconName = keyof typeof paths;

@Component({
  selector: 'shop-icon',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" [attr.fill]="filled() ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="paths[name()]" /></svg>`,
  styles: ':host { display: inline-flex; align-items: center; justify-content: center; flex: none; } svg { width: var(--icon-size, 1.25rem); height: var(--icon-size, 1.25rem); }',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly filled = input(false);
  protected readonly paths = paths;
}
