// Internal helpers (not exported from the entry point). All of them throw `TypeError` on bad input.

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001F\u007F]/;
// eslint-disable-next-line no-control-regex
const CONTROL_OR_SPACE = /[\s\u0000-\u001F\u007F]/;

/** A single-line text value: line breaks and tabs become a space, other control characters are rejected. */
export function oneLine(value: string, what: string): string {
  if (typeof value !== 'string') throw new TypeError(`${what} must be a string`);
  const text = value.replace(/\s+/g, ' ').trim();
  if (CONTROL.test(text)) throw new TypeError(`${what} must not contain control characters`);
  return text;
}

/** Same as {@link oneLine}, but an empty result is an error. */
export function requiredLine(value: string, what: string): string {
  const text = oneLine(value, what);
  if (text === '') throw new TypeError(`${what} must not be empty`);
  return text;
}

function parse(value: unknown, what: string): URL {
  if (typeof value !== 'string' || CONTROL_OR_SPACE.test(value)) {
    throw new TypeError(`${what} must be a URL without whitespace or control characters`);
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError(`${what} must be an absolute URL, got ${JSON.stringify(value)}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new TypeError(`${what} must use http or https, got ${JSON.stringify(value)}`);
  }
  return url;
}

/** An absolute http(s) URL. Returns the normalized form. */
export function httpUrl(value: string, what: string): string {
  return parse(value, what).href;
}

/** `https://example.com`: http(s), no path, query, fragment or credentials. Returns it without a trailing slash. */
export function originOf(value: string, what = 'origin'): string {
  const url = parse(value, what);
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password || value.endsWith('?') || value.endsWith('#')) {
    throw new TypeError(`${what} must be an origin such as https://example.com, got ${JSON.stringify(value)}`);
  }
  return url.origin;
}

/** An absolute http(s) URL or a path starting with a single `/`. Paths are resolved against `origin`. */
export function resolveUrl(origin: string, value: string, what: string): string {
  if (typeof value === 'string' && /^\/(?![/\\])/.test(value)) {
    return parse(origin + value, what).href;
  }
  return httpUrl(value, what);
}

/** Absolute http(s) URL, or a path starting with a single `/`, left as written (no origin needed). */
export function urlOrPath(value: string, what: string): string {
  if (typeof value === 'string' && /^\/(?![/\\])/.test(value)) {
    return parse('https://placeholder.invalid' + value, what).href.slice('https://placeholder.invalid'.length);
  }
  return httpUrl(value, what);
}

/** ISO 8601 text for a `Date`, or the given string after a single-line check. */
export function isoDate(value: string | Date, what: string): string {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new TypeError(`${what} is an invalid Date`);
    return value.toISOString();
  }
  return requiredLine(value, what);
}

const REL_TOKEN = /^[a-z][a-z0-9.-]*$/;

/** Checks a relation type: a registered name (`service-desc`) or an absolute http(s) URL. */
export function checkRelation(rel: string, what = 'rel'): string {
  if (REL_TOKEN.test(rel)) return rel;
  try {
    httpUrl(rel, what);
    return rel;
  } catch {
    throw new TypeError(`${what} must be a registered relation name or an absolute URL, got ${JSON.stringify(rel)}`);
  }
}
