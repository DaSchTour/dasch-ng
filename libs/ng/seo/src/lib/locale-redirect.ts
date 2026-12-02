export interface PagePathOptions {
  /** Extra path prefixes that are not pages, added to `/api/`, `/assets/`, `/_analog/` and `/.well-known/`. */
  exclude?: readonly string[];
}

export interface LocaleRedirectOptions extends PagePathOptions {
  /** Locale prefixes as used in URLs, for example `['en', 'de']`. */
  locales: readonly string[];
  /** Used when `Accept-Language` matches no locale. Must be one of `locales`. */
  defaultLocale: string;
}

export interface LocaleRedirect {
  /** `301` fixes the spelling of a prefix (`/DE/a` to `/de/a`), `302` picks a language. */
  status: 301 | 302;
  /** Always a path on the same origin, starting with the locale. */
  location: string;
}

const DEFAULT_EXCLUDE = ['/api/', '/assets/', '/_analog/', '/.well-known/'];
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/;

/**
 * Whether a path is a page that can have a locale prefix. Not pages: `/api/`, `/assets/`, `/_analog/`,
 * `/.well-known/` (and `options.exclude`), paths whose last segment has a file extension (`/logo.svg`), and
 * anything that does not start with a single `/`.
 */
export function isPagePath(pathname: string, options: PagePathOptions = {}): boolean {
  if (!/^\/(?![/\\])/.test(pathname) || CONTROL.test(pathname)) return false;
  const lower = pathname.toLowerCase();
  if (
    [...DEFAULT_EXCLUDE, ...(options.exclude ?? [])].some(
      (prefix) => lower.startsWith(prefix.toLowerCase()) || lower === prefix.toLowerCase().replace(/\/$/, ''),
    )
  )
    return false;
  return !/\.[a-z0-9]+$/i.test(lower.split('/').pop() ?? '');
}

function pick(acceptLanguage: string | null | undefined, locales: readonly string[]): string | null {
  const ranges = (acceptLanguage ?? '')
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { tag: tag.trim(), q: q ? Number(q.slice(2)) : 1, index };
    })
    .filter((r) => r.tag && r.tag !== '*' && r.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  for (const { tag } of ranges) {
    const exact = locales.find((l) => l.toLowerCase() === tag);
    if (exact) return exact;
    const primary = tag.split('-')[0];
    const related = locales.find((l) => l.toLowerCase().split('-')[0] === primary);
    if (related) return related;
  }
  return null;
}

/**
 * Decides whether a request needs a redirect to a locale prefixed URL. Pure function, no framework needed.
 *
 * - A path without a locale prefix gets `302` to the best match of `Accept-Language` (quality values are honoured),
 *   or to `defaultLocale`. The redirect is temporary because it depends on the visitor.
 * - A prefix with the wrong case (`/DE/a`) gets `301` to the configured spelling.
 * - Everything else returns `null`: a correct prefix, non-page paths (see {@link isPagePath}), and malformed input.
 *
 * `location` always starts with a configured locale and a single `/`, so it cannot point to another host
 * (no open redirect) and a second call on the result returns `null` (no redirect loop).
 *
 * @param pathname Path without query, as sent by the client (`/a/b`).
 * @param search Query string including the `?`, or an empty string.
 *
 * @throws Error when `defaultLocale` is not in `locales`.
 */
export function decideLocaleRedirect(
  pathname: string,
  search: string,
  acceptLanguage: string | null | undefined,
  options: LocaleRedirectOptions,
): LocaleRedirect | null {
  const { locales, defaultLocale } = options;
  if (!locales.includes(defaultLocale)) throw new Error(`defaultLocale ${JSON.stringify(defaultLocale)} is not in locales`);
  if (!isPagePath(pathname, options) || CONTROL.test(search)) return null;
  const query = search.startsWith('?') && search.length > 1 ? search : '';

  const [, first, ...rest] = pathname.split('/');
  const tail = rest.length ? `/${rest.join('/')}` : '';
  const locale = locales.find((l) => l.toLowerCase() === first.toLowerCase());
  if (locale === first) return null;
  if (locale) return { status: 301, location: `/${locale}${tail}${query}` };
  return { status: 302, location: `/${pick(acceptLanguage, locales) ?? defaultLocale}${pathname === '/' ? '' : pathname}${query}` };
}
