import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { EnvironmentProviders, PLATFORM_ID, inject, makeEnvironmentProviders } from '@angular/core';
import { injectRequest } from '@analogjs/router/tokens';
import { normalizeOrigin, requestOrigin } from '@dasch-ng/seo';
import { SEO_ORIGIN } from '@dasch-ng/seo/angular';

export interface SeoOriginOptions {
  /** Public URL of the site, for example `https://example.com`. When set it is used on server and browser. */
  siteUrl?: string;
  /** Hosts the app may be served on. Used on the server only when `siteUrl` is not set, see `requestOrigin`. */
  allowedHosts?: readonly string[];
}

/**
 * Provides `SEO_ORIGIN` for an AnalogJS app. A configured `siteUrl` always wins. Otherwise the server derives the
 * origin from the request (only for `allowedHosts`, a forged `Host` header yields `null`, which leaves canonical tags
 * untouched), and the browser uses `location.origin`.
 *
 * @example
 * // app.config.ts
 * providers: [provideSeoOrigin({ siteUrl: 'https://example.com' }), provideSeoHead()]
 */
export function provideSeoOrigin(options: SeoOriginOptions = {}): EnvironmentProviders {
  const siteUrl = options.siteUrl === undefined ? undefined : normalizeOrigin(options.siteUrl, 'siteUrl');
  return makeEnvironmentProviders([
    {
      provide: SEO_ORIGIN,
      useFactory: (): string | null => {
        if (siteUrl) return siteUrl;
        const request = injectRequest();
        if (request) return options.allowedHosts ? requestOrigin(request.headers, { allowedHosts: options.allowedHosts }) : null;
        // Only a real browser: a server side DOM (prerendering) has a `location` too, but not the public one.
        return isPlatformBrowser(inject(PLATFORM_ID)) ? (inject(DOCUMENT).defaultView?.location.origin ?? null) : null;
      },
    },
  ]);
}
