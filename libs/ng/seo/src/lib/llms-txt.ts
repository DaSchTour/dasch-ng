import { oneLine, originOf, requiredLine, resolveUrl } from './validate';

export interface LlmsTxtLink {
  title: string;
  /** Absolute http(s) URL or a path starting with `/` (resolved against `origin`). */
  url: string;
  /** Short note shown after the link. */
  description?: string;
}

export interface LlmsTxtSection {
  /** Written as an `##` heading. */
  title: string;
  /** Optional short paragraph before the list. */
  summary?: string;
  links: readonly LlmsTxtLink[];
}

export interface LlmsTxtOptions {
  /** Site origin such as `https://example.com`. Used to resolve link paths. */
  origin: string;
  /** Name of the site or project (the `#` heading). */
  title: string;
  /** One-line summary, written as a blockquote. */
  summary?: string;
  /** Free paragraphs after the summary. Lines must not start with `#` or `##` (those levels are reserved). */
  details?: readonly string[];
  sections?: readonly LlmsTxtSection[];
}

const escapeLinkText = (s: string) => s.replace(/[\\[\]]/g, '\\$&');
const safeUrl = (u: string) => u.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'));

/**
 * Builds an `llms.txt` file ([llmstxt.org](https://llmstxt.org), a community proposal): a Markdown file that gives
 * language models a short, curated map of a site. Order: `#` title, `>` summary, free paragraphs, `##` sections with
 * link lists (`- [Title](URL): note`).
 *
 * One-line values (titles, summary, notes) have line breaks collapsed to a space, so they cannot add headings or list
 * items. `[`, `]` and `\` in link titles are escaped, `(` and `)` in URLs are percent-encoded.
 * The current spec gives no special meaning to a section called `Optional`; use it as a normal section name.
 *
 * @example
 * buildLlmsTxt({
 *   origin: 'https://example.com',
 *   title: 'Example',
 *   summary: 'Example sells widgets.',
 *   sections: [{ title: 'Docs', links: [{ title: 'Guide', url: '/guide.md', description: 'Getting started' }] }],
 * });
 *
 * @throws TypeError for an invalid origin or URL, an empty title, control characters, or a paragraph line
 *   that starts with `#` or `##`.
 */
export function buildLlmsTxt(options: LlmsTxtOptions): string {
  const origin = originOf(options.origin);
  const blocks = [`# ${requiredLine(options.title, 'title')}`];
  if (options.summary !== undefined) {
    const summary = requiredLine(options.summary, 'summary');
    blocks.push(`> ${summary}`);
  }
  for (const detail of options.details ?? []) {
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(detail)) throw new TypeError('details must not contain control characters');
    const text = detail.replace(/\r\n?/g, '\n').trim();
    // Up to 3 leading spaces still make an ATX heading, and an underline of = or - makes a setext heading.
    if (/^ {0,3}#{1,2}(\s|$)/m.test(text) || /^ {0,3}(=+|-+)[ \t]*$/m.test(text.replace(/^[^\n]*\n?/, ''))) {
      throw new TypeError('details must not contain # or ## headings (reserved by llms.txt)');
    }
    if (text) blocks.push(text);
  }
  for (const section of options.sections ?? []) {
    const lines = [`## ${requiredLine(section.title, 'section title')}`];
    if (section.summary !== undefined) lines.push('', requiredLine(section.summary, 'section summary'));
    lines.push('');
    for (const link of section.links) {
      const note = link.description === undefined ? '' : oneLine(link.description, 'link description');
      lines.push(
        `- [${escapeLinkText(requiredLine(link.title, 'link title'))}](${safeUrl(resolveUrl(origin, link.url, 'link url'))})${note ? `: ${note}` : ''}`,
      );
    }
    blocks.push(lines.join('\n'));
  }
  return blocks.join('\n\n') + '\n';
}
