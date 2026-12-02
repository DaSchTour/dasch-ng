export interface SiteCacheOptions {
  /** Whether the origin comes from configuration (`true`) or was derived from the request (`false`). */
  configured: boolean;
  /** `max-age` in seconds for a configured origin. Default one hour. */
  maxAge?: number;
}

/**
 * `Cache-Control` (and `Vary`) for responses that contain the site origin, such as sitemaps or canonical links.
 *
 * With a configured origin the body is the same for every request, so it may be cached publicly. An origin derived from
 * the request depends on `Host` and `X-Forwarded-Proto`: those responses must not be shared between clients, or one
 * forged `Host` header can poison a cache (`private, no-cache` plus `Vary`).
 *
 * @throws RangeError when `maxAge` is not a non-negative integer.
 */
export function siteCacheHeaders(options: SiteCacheOptions): Record<string, string> {
  const maxAge = options.maxAge ?? 3600;
  if (!Number.isInteger(maxAge) || maxAge < 0) throw new RangeError(`maxAge must be a non-negative integer, got ${maxAge}`);
  return options.configured ? { 'Cache-Control': `public, max-age=${maxAge}` } : { 'Cache-Control': 'private, no-cache', Vary: 'Host, X-Forwarded-Proto' };
}
