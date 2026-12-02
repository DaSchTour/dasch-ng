import { normalizeOrigin, requestOrigin } from '@dasch-ng/seo';
import type { H3Event } from 'h3';

export interface SiteOriginOptions {
  /**
   * The public URL of the site, for example `https://example.com`. When set, it is always used and the request is
   * never consulted. Recommended for production.
   */
  siteUrl?: string;
  /** Hosts the app may be served on. Used only when `siteUrl` is not set, see `requestOrigin`. */
  allowedHosts?: readonly string[];
}

/** Result of {@link resolveSiteOrigin}. */
export interface SiteOrigin {
  /** `https://example.com`, without trailing slash. */
  origin: string;
  /** `true` when it comes from `siteUrl`, `false` when it was derived from the request. */
  configured: boolean;
}

/**
 * Finds the public origin of the site for a request. A configured `siteUrl` wins. Otherwise the origin is derived
 * from `Host` and `X-Forwarded-Proto`, but only for hosts in `allowedHosts` (see `requestOrigin`).
 *
 * @returns `null` when no origin can be trusted: no `siteUrl`, and the host is missing or not allowed.
 * @throws TypeError when `siteUrl` is not a valid origin (a configuration error).
 */
export function resolveSiteOrigin(event: H3Event, options: SiteOriginOptions): SiteOrigin | null {
  if (options.siteUrl !== undefined) return { origin: normalizeOrigin(options.siteUrl, 'siteUrl'), configured: true };
  if (!options.allowedHosts) return null;
  const origin = requestOrigin(event.node.req.headers, { allowedHosts: options.allowedHosts });
  return origin ? { origin, configured: false } : null;
}
