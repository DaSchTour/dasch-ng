import { originOf } from './validate';

function quality(accept: string, type: string): number {
  let best = -1;
  for (const part of accept.split(',')) {
    const [range, ...params] = part.trim().toLowerCase().split(';');
    if (range.trim() !== type) continue;
    const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
    const value = q ? Number(q.slice(2)) : 1;
    best = Math.max(best, Number.isNaN(value) ? 0 : value);
  }
  return best;
}

/**
 * Whether an `Accept` header asks for `text/markdown` over `text/html`.
 * Only explicit media types count: wildcards never select Markdown.
 *
 * @example
 * prefersMarkdown('text/markdown, text/html;q=0.8'); // true
 * prefersMarkdown('text/html, *' + '/*'); // false
 */
export function prefersMarkdown(accept: string | null | undefined): boolean {
  if (!accept) return false;
  const markdown = quality(accept, 'text/markdown');
  return markdown > 0 && markdown > quality(accept, 'text/html');
}

/** `Content-Type` of Markdown responses. */
export const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8';

/**
 * Whether a response body is an HTML document. With a `Content-Type`, only that is checked
 * (`text/html` or `application/xhtml+xml`). Without one, the body must start with a doctype or `<html`.
 */
export function isHtmlDocument(body: string, contentType?: string | null): boolean {
  if (contentType !== undefined && contentType !== null) return /^\s*(text\/html|application\/xhtml\+xml)\s*(;|$)/i.test(contentType);
  return /^(\uFEFF)?\s*(<!doctype\s+html|<html[\s>])/i.test(body);
}

/** Rough token count for Markdown or plain text (about four characters per token). Meant for a size hint, not billing. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface HtmlToMarkdownOptions {
  /** Converts an HTML fragment to Markdown, for example with a library such as Turndown. Not bundled on purpose. */
  convert: (html: string) => string;
  /** Public origin (`https://example.com`). Root-relative links (`/guide`) in the result become absolute. */
  origin?: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/gi, (match, dec, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? match;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : match;
  });
}

function attribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
  return match ? decodeEntities(match[1] ?? match[2] ?? match[3]) : undefined;
}

// A JSON string is a valid double-quoted YAML scalar, so quotes, colons, `---` and line breaks cannot break out.
const yaml = (value: string) => JSON.stringify(value.replace(/\s+/g, ' ').trim());

/**
 * Turns an HTML page into a Markdown document for AI agents: YAML front matter (`title`, `description`, `canonical`
 * from the `<head>`), then the Markdown of `<main>` (or `<body>` when there is no `<main>`).
 *
 * The converter is passed in, so this package carries no HTML parser. Scripts, styles, templates and comments are
 * removed before the content is selected. Front matter values are quoted, a canonical URL that is not http(s) is
 * left out, and with `origin` root-relative Markdown links and images are made absolute.
 *
 * @example
 * import TurndownService from 'turndown';
 * const turndown = new TurndownService();
 * htmlToMarkdownDocument(html, { convert: (h) => turndown.turndown(h), origin: 'https://example.com' });
 */
export function htmlToMarkdownDocument(html: string, options: HtmlToMarkdownOptions): string {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const head = /<head\b[^>]*>([\s\S]*?)<\/head\s*>/i.exec(clean)?.[1] ?? '';
  const title = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(head)?.[1];
  const tags = head.match(/<(?:meta|link)\b[^>]*>/gi) ?? [];
  const description = tags
    .map((t) => (/^<meta/i.test(t) && attribute(t, 'name')?.toLowerCase() === 'description' ? attribute(t, 'content') : undefined))
    .find(Boolean);

  const canonical = tags
    .map((t) => (/^<link/i.test(t) && attribute(t, 'rel')?.toLowerCase() === 'canonical' ? attribute(t, 'href') : undefined))
    // eslint-disable-next-line no-control-regex
    .find((href) => href && /^https?:\/\//i.test(href) && !/[\s\u0000-\u001F\u007F]/.test(href));

  const main = /<main\b[^>]*>([\s\S]*)<\/main\s*>/i.exec(clean)?.[1];
  const body = main ?? /<body\b[^>]*>([\s\S]*?)(?:<\/body\s*>|$)/i.exec(clean)?.[1] ?? clean.replace(/<head\b[\s\S]*?<\/head\s*>/i, '');
  let markdown = options.convert(body).trim();
  if (options.origin !== undefined) {
    const origin = originOf(options.origin);
    markdown = markdown.replace(/\]\((\/(?![/\\])[^)\s]*)/g, (_m, path) => `](${origin}${path}`);
  }

  const front = [
    title ? `title: ${yaml(decodeEntities(title))}` : '',
    description ? `description: ${yaml(description)}` : '',
    canonical ? `canonical: ${yaml(canonical)}` : '',
  ].filter(Boolean);
  return front.length ? `---\n${front.join('\n')}\n---\n\n${markdown}\n` : `${markdown}\n`;
}
