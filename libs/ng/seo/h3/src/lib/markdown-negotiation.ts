import {
  MARKDOWN_CONTENT_TYPE,
  estimateTokens,
  normalizeOrigin,
  htmlToMarkdownDocument,
  isHtmlDocument,
  prefersMarkdown,
  type HtmlToMarkdownOptions,
} from '@dasch-ng/seo';
import { type H3Event, appendResponseHeader, getRequestHeader, getResponseHeader, removeResponseHeader, setResponseHeader } from 'h3';

/** Larger pages are sent as HTML: converting a body of this size costs more than an agent gains from Markdown. */
const MAX_HTML_LENGTH = 5_000_000;

/** The part of the Nitro app that {@link markdownNegotiation} uses. Declared here so that `nitropack` is not needed. */
export interface NitroAppLike {
  hooks: {
    hook(name: 'beforeResponse', handler: (event: H3Event, response: { body?: unknown }) => void | Promise<void>): unknown;
  };
}

/**
 * Creates a Nitro plugin that serves Markdown to agents. When a request sends `Accept: text/markdown` (and prefers it
 * to HTML, see `prefersMarkdown`), an HTML page response is converted with `htmlToMarkdownDocument`. The status code
 * stays, `Content-Type` becomes Markdown and `x-markdown-tokens` gives a size hint. HTML responses always get
 * `Vary: Accept`, so caches keep both versions apart.
 *
 * Only string bodies of `GET` and `HEAD` requests (up to 5 MB) are converted. If the converter throws, the original HTML is sent.
 * Relative links become absolute with `options.origin`, which comes from configuration and never from the `Host`
 * header.
 *
 * @throws TypeError when `options.origin` is not a valid origin.
 *
 * @example
 * // src/server/plugins/markdown.ts
 * import { defineNitroPlugin } from 'nitropack/runtime';
 * import TurndownService from 'turndown';
 * const turndown = new TurndownService();
 * export default defineNitroPlugin(markdownNegotiation({ convert: (html) => turndown.turndown(html), origin: 'https://example.com' }));
 */
export function markdownNegotiation(options: HtmlToMarkdownOptions): (nitroApp: NitroAppLike) => void {
  if (options.origin !== undefined) normalizeOrigin(options.origin, 'origin'); // fail at startup, not on the first request
  return (nitroApp) => {
    nitroApp.hooks.hook('beforeResponse', (event, response) => {
      if (event.method !== 'GET' && event.method !== 'HEAD') return;
      const body = response.body;
      // Without a `Content-Type` h3 sends a string as HTML, so look at the body then (not at an empty type).
      const contentType = getResponseHeader(event, 'content-type');
      if (typeof body !== 'string' || body.length > MAX_HTML_LENGTH || !isHtmlDocument(body, contentType === undefined ? undefined : String(contentType)))
        return;

      const vary = String(getResponseHeader(event, 'vary') ?? '');
      if (!/(^|,)\s*(accept|\*)\s*(,|$)/i.test(vary)) appendResponseHeader(event, 'Vary', 'Accept');
      if (!prefersMarkdown(getRequestHeader(event, 'accept'))) return;

      let markdown: string;
      try {
        markdown = htmlToMarkdownDocument(body, options);
      } catch (error) {
        console.error('markdownNegotiation: conversion failed, sending HTML', error);
        return;
      }
      response.body = markdown;
      setResponseHeader(event, 'Content-Type', MARKDOWN_CONTENT_TYPE);
      setResponseHeader(event, 'x-markdown-tokens', String(estimateTokens(markdown)));
      removeResponseHeader(event, 'content-length');
    });
  };
}
