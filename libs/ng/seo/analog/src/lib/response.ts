import { DOCUMENT } from '@angular/common';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { injectResponse } from '@analogjs/router/tokens';

/** Sets the status of the server response. Does nothing in the browser. Call in an injection context. */
function setStatus(status: number, headers: Record<string, string> = {}): void {
  const response = injectResponse();
  if (!response) return;
  response.statusCode = status;
  for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
}

/**
 * Makes the server answer `404` for the page being rendered (a not found page must not answer `200`).
 * Does nothing in the browser. Call it in an injection context, for example in a component constructor.
 */
export function setNotFoundStatus(): void {
  setStatus(404);
}

/**
 * Makes the server answer `503 Service Unavailable` with `Retry-After`, so crawlers come back later instead of
 * indexing an error page. Does nothing in the browser. Call it in an injection context.
 *
 * @param retryAfterSeconds Whole seconds, at least 1.
 * @throws RangeError for a value that is not a positive integer.
 */
export function setUnavailableStatus(retryAfterSeconds: number): void {
  if (!Number.isInteger(retryAfterSeconds) || retryAfterSeconds < 1)
    throw new RangeError(`retryAfterSeconds must be a positive integer, got ${retryAfterSeconds}`);
  setStatus(503, { 'Retry-After': String(retryAfterSeconds) });
}

/**
 * Redirects to a path of this app. On the server it sets the status and the `Location` header. In the browser it
 * navigates with `Router.navigateByUrl(url, { replaceUrl: true })`. Call it in an injection context.
 *
 * Only paths are accepted (`/de/about?x=1`), never other hosts, so a redirect target taken from user input cannot
 * become an open redirect.
 *
 * @param status `301`, `302` (default) or `308`.
 * @throws TypeError unless `url` starts with a single `/` and has no control characters or backslashes.
 */
export function redirectTo(url: string, status: 301 | 302 | 308 = 302): void {
  // eslint-disable-next-line no-control-regex
  if (!/^\/(?![/\\])/.test(url) || /[\\\u0000-\u001F\u007F]/.test(url))
    throw new TypeError(`redirect target must be a path starting with a single "/", got ${JSON.stringify(url)}`);
  const response = injectResponse();
  const router = inject(Router);
  if (response) setStatus(status, { Location: url });
  else if (inject(DOCUMENT).defaultView) void router.navigateByUrl(url, { replaceUrl: true });
}
