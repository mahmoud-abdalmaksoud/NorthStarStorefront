import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { provideRouter, withInMemoryScrolling, withViewTransitions, TitleStrategy } from '@angular/router';
import { routes } from './app.routes';
import { bearerInterceptor } from './core/auth/bearer';
import { Session } from './core/auth/session';
import { StorefrontTitle } from './core/config/seo';
import { ThemeService } from './core/config/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      routes,
      withInMemoryScrolling({ scrollPositionRestoration: 'enabled', anchorScrolling: 'enabled' }),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition }) => {
          if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            transition.skipTransition();
          }
        },
      }),
    ),
    provideHttpClient(withInterceptors([bearerInterceptor])),
    provideClientHydration(withEventReplay()),
    provideAppInitializer(() => {
      inject(ThemeService).init();
      return inject(Session).restoreIfHinted();
    }),
    { provide: TitleStrategy, useClass: StorefrontTitle },
  ],
};
