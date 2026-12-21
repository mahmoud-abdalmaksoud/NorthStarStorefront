import { DOCUMENT } from '@angular/common';
import { Injectable, RESPONSE_INIT, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { STOREFRONT } from './storefront';

interface PageMetadata {
  title: string;
  description?: string;
  path?: string;
  image?: string;
  private?: boolean;
  data?: object;
}

@Injectable({ providedIn: 'root' })
export class Seo {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly response = inject(RESPONSE_INIT, { optional: true });

  status(code: number) {
    if (this.response) this.response.status = code;
  }

  set(page: PageMetadata) {
    const title = page.title + ' | ' + STOREFRONT.name;
    this.title.setTitle(title);
    this.update('name', 'description', page.description);
    this.update('name', 'robots', page.private ? 'noindex, nofollow' : undefined);
    this.update('property', 'og:title', page.private ? undefined : title);
    this.update('property', 'og:description', page.description);
    this.update('property', 'og:image', page.image);
    const canonical = STOREFRONT.siteOrigin && page.path
      ? new URL(page.path, STOREFRONT.siteOrigin).href : '';
    this.update('property', 'og:url', canonical || undefined);
    this.remove('link[rel=canonical]');
    if (canonical) {
      const link = this.document.createElement('link');
      link.rel = 'canonical';
      link.href = canonical;
      this.document.head.appendChild(link);
    }
    this.remove('#northstar-structured-data');
    if (page.data) {
      const script = this.document.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'northstar-structured-data';
      script.textContent = JSON.stringify(page.data).replace(/</g, '\\u003c');
      this.document.head.appendChild(script);
    }
  }

  private update(attribute: 'name' | 'property', key: string, content?: string) {
    if (content) this.meta.updateTag({ [attribute]: key, content });
    else this.meta.removeTag(attribute + '="' + key + '"');
  }

  private remove(selector: string) {
    const element = this.document.querySelector(selector);
    if (element) element.parentNode?.removeChild(element);
  }
}

@Injectable()
export class StorefrontTitle extends TitleStrategy {
  private readonly seo = inject(Seo);

  override updateTitle(snapshot: RouterStateSnapshot) {
    let route = snapshot.root;
    while (route.firstChild) route = route.firstChild;
    this.seo.set({
      title: this.buildTitle(snapshot) ?? 'Everyday apparel',
      private: route.data['private'] === true,
      description: typeof route.data['description'] === 'string' ? route.data['description'] : undefined,
      path: typeof route.data['path'] === 'string' ? route.data['path'] : undefined,
    });
  }
}
