import { normalizeOrigin, siteCacheHeaders } from '@dasch-ng/seo';
import { defineEventHandler, type EventHandler, type H3Event, setResponseHeader, setResponseHeaders, setResponseStatus } from 'h3';
import { resolveSiteOrigin, type SiteOriginOptions } from './origin';

/** Passed to {@link SeoHandlerOptions.build}. */
export interface SeoHandlerContext {
  origin: string;
  event: H3Event;
}

export interface SeoHandlerOptions {
  /** `Content-Type` of the response, for example `application/xml; charset=utf-8`. */
  contentType: string;
  origin: SiteOriginOptions;
  /** Creates the body. Objects are sent as JSON. */
  build: (context: SeoHandlerContext) => string | object | Promise<string | object>;
  /** Adds `Access-Control-Allow-Origin: *`. For public documents that scripts on other sites may read. */
  cors?: boolean;
  /** `max-age` in seconds when the origin is configured, default one hour. See `siteCacheHeaders`. */
  cacheSeconds?: number;
}

/**
 * Creates a Nitro/h3 handler for a document that contains the site origin (sitemap, `llms.txt`, discovery files).
 *
 * It sets the content type, the cache headers of `siteCacheHeaders` (public only for a configured origin) and,
 * on request, CORS. When no trusted origin is available it answers `500` with a fixed text and no details, because
 * a document with a wrong origin would be worse than none.
 *
 * @throws TypeError or RangeError at creation for an invalid `siteUrl` or `cacheSeconds`.
 *
 * @example
 * // src/server/routes/sitemap.xml.ts
 * export default defineSeoHandler({
 *   contentType: 'application/xml; charset=utf-8',
 *   origin: { siteUrl: 'https://example.com' },
 *   build: ({ origin }) => buildSitemap([{ loc: `${origin}/` }]),
 * });
 */
export function defineSeoHandler(options: SeoHandlerOptions): EventHandler {
  // Configuration errors stop the server at startup, not on the first request.
  if (options.origin.siteUrl !== undefined) normalizeOrigin(options.origin.siteUrl, 'siteUrl');
  siteCacheHeaders({ configured: true, maxAge: options.cacheSeconds });
  return defineEventHandler(async (event) => {
    const site = resolveSiteOrigin(event, options.origin);
    if (!site) {
      setResponseStatus(event, 500);
      setResponseHeaders(event, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      return 'Internal Server Error';
    }
    const body = await options.build({ origin: site.origin, event });
    setResponseHeader(event, 'Content-Type', options.contentType);
    setResponseHeaders(event, siteCacheHeaders({ configured: site.configured, maxAge: options.cacheSeconds }));
    if (options.cors) setResponseHeader(event, 'Access-Control-Allow-Origin', '*');
    return typeof body === 'string' ? body : JSON.stringify(body);
  });
}
