import {
  type HttpLink,
  type LocaleRedirectOptions,
  type SecurityHeadersOptions,
  buildLinkHeader,
  buildSecurityHeaders,
  decideLocaleRedirect,
  isPagePath,
  normalizeOrigin,
} from '@dasch-ng/seo';
import {
  type EventHandler,
  type H3Event,
  appendResponseHeader,
  defineEventHandler,
  getRequestHeader,
  getRequestProtocol,
  sendRedirect,
  setResponseHeader,
  setResponseHeaders,
  setResponseStatus,
} from 'h3';

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/;

/** Path and query as sent by the client. Not parsed as a URL: `//host/x` must stay a path. */
function splitPath(event: H3Event): { pathname: string; search: string } {
  const raw = event.node.req.url ?? '/';
  const i = raw.indexOf('?');
  return i === -1 ? { pathname: raw, search: '' } : { pathname: raw.slice(0, i), search: raw.slice(i) };
}

const isGetOrHead = (event: H3Event) => event.method === 'GET' || event.method === 'HEAD';

export interface LinkHeaderMiddlewareOptions {
  /** Decides per path whether the header is sent. Default: `isPagePath` (HTML pages, not assets or APIs). */
  isPage?: (pathname: string) => boolean;
}

/**
 * Middleware that adds a `Link` header (see `buildLinkHeader`) to page responses, for example
 * `rel="api-catalog"` for agent discovery. Fixed links are validated once, when the middleware is created.
 *
 * @example
 * // src/server/middleware/link-header.ts
 * export default linkHeaderMiddleware([{ href: '/.well-known/api-catalog', rel: 'api-catalog' }]);
 */
export function linkHeaderMiddleware(
  links: readonly HttpLink[] | ((event: H3Event) => readonly HttpLink[]),
  options: LinkHeaderMiddlewareOptions = {},
): EventHandler {
  const fixed = typeof links === 'function' ? null : buildLinkHeader(links);
  const isPage = options.isPage ?? ((pathname: string) => isPagePath(pathname));
  return defineEventHandler((event) => {
    if (!isPage(splitPath(event).pathname)) return;
    const value = fixed ?? buildLinkHeader((links as (event: H3Event) => readonly HttpLink[])(event));
    if (value) appendResponseHeader(event, 'Link', value);
  });
}

/**
 * Middleware that adds the headers of `buildSecurityHeaders`. `Strict-Transport-Security` is only sent over https
 * (the protocol follows `X-Forwarded-Proto`, as set by your proxy). Fixed options are validated once, at creation.
 *
 * @example
 * // src/server/middleware/security-headers.ts
 * export default securityHeadersMiddleware({ extraSources: { 'img-src': ['https://cdn.example.com'] } });
 */
export function securityHeadersMiddleware(options: SecurityHeadersOptions | ((event: H3Event) => SecurityHeadersOptions) = {}): EventHandler {
  const fixed = typeof options === 'function' ? null : { https: buildSecurityHeaders(options), http: buildSecurityHeaders({ ...options, hstsMaxAge: false }) };
  return defineEventHandler((event) => {
    const secure = getRequestProtocol(event) === 'https';
    if (fixed) return void setResponseHeaders(event, secure ? fixed.https : fixed.http);
    const dynamic = options as (event: H3Event) => SecurityHeadersOptions;
    setResponseHeaders(event, buildSecurityHeaders(secure ? dynamic(event) : { ...dynamic(event), hstsMaxAge: false }));
  });
}

/**
 * Middleware that redirects page requests to a locale prefixed URL, see `decideLocaleRedirect`.
 * Only `GET` and `HEAD` are redirected. The `302` answer carries `Vary: Accept-Language` and no caching.
 *
 * @example
 * // src/server/middleware/locale.ts
 * export default localeRedirectMiddleware({ locales: ['en', 'de'], defaultLocale: 'en' });
 */
export function localeRedirectMiddleware(options: LocaleRedirectOptions): EventHandler {
  decideLocaleRedirect('/', '', undefined, options); // validates the configuration once
  return defineEventHandler((event) => {
    if (!isGetOrHead(event)) return;
    const { pathname, search } = splitPath(event);
    const decision = decideLocaleRedirect(pathname, search, getRequestHeader(event, 'accept-language'), options);
    if (!decision) return;
    if (decision.status === 302) setResponseHeaders(event, { Vary: 'Accept-Language', 'Cache-Control': 'private, no-cache' });
    return sendRedirect(event, decision.location, decision.status);
  });
}

export interface HostRedirectOptions {
  /** Hosts to redirect away from, for example `['www.example.com']`. Compared case-insensitively with the `Host` header. */
  from: string | readonly string[];
  /** The main site as origin, for example `https://example.com`. The only place a redirect can lead to. */
  to: string;
}

/**
 * Middleware that redirects a secondary host to the main host with `301`. Path and query stay the same. The target
 * comes from configuration, never from the request, so a forged `Host` header cannot redirect anywhere else.
 *
 * @throws TypeError when `to` is not a valid origin.
 *
 * @example
 * // src/server/middleware/host.ts
 * export default hostRedirectMiddleware({ from: 'www.example.com', to: 'https://example.com' });
 */
export function hostRedirectMiddleware(options: HostRedirectOptions): EventHandler {
  const target = normalizeOrigin(options.to, 'to');
  const from = (typeof options.from === 'string' ? [options.from] : options.from).map((h) => h.toLowerCase());
  return defineEventHandler((event) => {
    const host = getRequestHeader(event, 'host')?.trim().toLowerCase();
    if (!host || !from.includes(host)) return;
    const { pathname, search } = splitPath(event);
    // A request target that is not a path (`GET http://x/ HTTP/1.1`) would be glued onto the host name.
    if (!pathname.startsWith('/') || CONTROL.test(pathname + search)) {
      setResponseStatus(event, 400);
      return 'Bad Request';
    }
    // The target origin always comes first, so whatever the path looks like it stays on that host.
    return sendRedirect(event, `${target}${pathname}${search}`, 301);
  });
}

export interface NotFoundHandlerOptions {
  /**
   * Which paths get a real `404`: `well-known` for everything under `/.well-known/`, `markdown` for paths ending in
   * `.md`. Default both.
   */
  paths?: readonly ('well-known' | 'markdown')[];
}

function normalize(pathname: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    decoded = pathname;
  }
  // Collapse leading slashes so that `//host/x` is not read as a host, then resolve `.` and `..` segments.
  return new URL(decoded.replace(/^[/\\]+/, '/').replace(/\\/g, '/'), 'http://localhost').pathname.toLowerCase();
}

/**
 * Handler that answers unknown `/.well-known/**` and `*.md` paths with a real `404` instead of the app shell
 * (a single page app answers every path with `200` and HTML, which confuses agents and crawlers). Other paths are
 * not touched: the handler returns nothing, and the next handler runs. The path is decoded and normalized first, so
 * `/x/../.well-known/y` and `%2e%2e` are matched like their plain forms.
 *
 * Register it as a catch-all route for `.well-known`, where files and routes with a specific name still win, and
 * as middleware for `.md` (middleware runs before routes, so use `paths: ['markdown']` there).
 *
 * @example
 * // src/server/routes/.well-known/[...path].ts
 * export default notFoundHandler({ paths: ['well-known'] });
 */
export function notFoundHandler(options: NotFoundHandlerOptions = {}): EventHandler {
  const kinds = options.paths ?? ['well-known', 'markdown'];
  return defineEventHandler((event) => {
    const { pathname } = splitPath(event);
    const path = normalize(pathname);
    // The raw path counts too: `/.well-known/%2e%2e/x` reaches a `.well-known` catch-all route, which must not answer an empty 204.
    const wellKnown = path.startsWith('/.well-known/') || pathname.toLowerCase().startsWith('/.well-known/');
    const hit = (kinds.includes('well-known') && wellKnown) || (kinds.includes('markdown') && path.endsWith('.md'));
    if (!hit) return;
    setResponseStatus(event, 404);
    setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8');
    return 'Not Found';
  });
}
