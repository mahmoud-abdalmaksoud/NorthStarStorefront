import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, appConfig).catch(() => {
  document.querySelector('app-root')?.replaceChildren('NorthStar could not start. Reload the page to try again.');
});
