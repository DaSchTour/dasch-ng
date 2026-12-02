const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? Intl.Segmenter : undefined;

/** Length in code points, so an emoji or a character outside the BMP counts as one. */
const size = (s: string) => [...s].length;

export interface PageTitleOptions {
  /** Text between title and brand. Default `' | '`. */
  separator?: string;
  /** Longest title to produce, in characters. Default 60, about what search results show. */
  max?: number;
}

const collapse = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Appends the brand to a page title (`Pricing | Example`) as long as the result fits `max` characters.
 * A longer result returns the title alone, because the brand is the part that matters least.
 * An empty title gives the brand, an empty brand gives the title.
 *
 * @example
 * pageTitle('Pricing', 'Example'); // 'Pricing | Example'
 */
export function pageTitle(title: string, brand: string, options: PageTitleOptions = {}): string {
  const t = collapse(title);
  const b = collapse(brand);
  if (!t) return b;
  if (!b) return t;
  const full = `${t}${options.separator ?? ' | '}${b}`;
  return size(full) <= (options.max ?? 60) ? full : t;
}

function cut(text: string, limit: number): string {
  const Segmenter = segmenter;
  const take = (granularity: 'word' | 'grapheme') => {
    let out = '';
    let count = 0;
    for (const { segment } of new (Segmenter as typeof Intl.Segmenter)(undefined, { granularity }).segment(text)) {
      const n = size(segment);
      if (count + n > limit) break;
      out += segment;
      count += n;
    }
    return out;
  };
  if (!segmenter) {
    // Without Intl.Segmenter, cut at the last space before the limit. Code points are never split.
    const head = [...text].slice(0, limit).join('');
    const space = head.lastIndexOf(' ');
    return space > 0 ? head.slice(0, space) : head;
  }
  // Whole words first. A first word longer than the limit is cut between characters instead.
  return take('word').trim() || take('grapheme');
}

/**
 * Turns text into a meta description: whitespace is collapsed, and text longer than `max` characters is cut at a
 * word boundary and ends with `…` (the ellipsis counts towards `max`). Uses `Intl.Segmenter`, so surrogate pairs,
 * combined characters and words in languages without spaces are not split.
 *
 * @returns `null` when the text is empty, so you can omit the tag.
 *
 * @example
 * toMetaDescription('A  long\ntext …', 20); // 'A long text …'
 */
export function toMetaDescription(text: string, max = 160): string | null {
  const clean = collapse(text);
  if (!clean) return null;
  if (size(clean) <= max) return clean;
  const head = cut(clean, Math.max(max - 1, 0)).replace(/[\s,;:.\-\u2013\u2014]+$/, '');
  return head + '…';
}
