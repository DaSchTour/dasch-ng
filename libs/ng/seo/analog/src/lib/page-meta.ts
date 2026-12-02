import type { MetaTag } from '@analogjs/router';
import { toMetaDescription } from '@dasch-ng/seo';
import type { ResolveFn } from '@angular/router';

/** A text, or a function that creates it each time the route resolves, for example `() => $localize\`...\``. */
export type MetaText = string | (() => string);

export interface PageMetaOptions {
  /** Used for `og:title`. Set the document title with the `title` field of `routeMeta`. */
  title: MetaText;
  /** Shortened to 160 characters for `description` and used in full for `og:description`. */
  description: MetaText;
  /** Absolute URL of the preview image. Switches `twitter:card` to `summary_large_image`. */
  image?: MetaText;
  /** `og:type`, default `website`. */
  type?: string;
}

const text = (value: MetaText) => (typeof value === 'function' ? value() : value);

/**
 * Creates the `meta` tags for an AnalogJS page: `description`, `og:title`, `og:description`, `og:type`, `og:image`
 * and `twitter:card`. Use it as `routeMeta.meta`. It returns a resolver, so function texts run on every
 * navigation and every server request (which keeps `$localize` texts in the right language).
 *
 * @example
 * // about.page.ts
 * export const routeMeta: RouteMeta = {
 *   title: 'About us',
 *   meta: pageMeta({ title: 'About us', description: () => $localize`We build things.`, image: 'https://example.com/og.png' }),
 * };
 */
export function pageMeta(options: PageMetaOptions): ResolveFn<MetaTag[]> {
  return () => {
    const description = text(options.description);
    const image = options.image === undefined ? undefined : text(options.image);
    const short = toMetaDescription(description);
    return [
      ...(short ? [{ name: 'description', content: short }] : []),
      { property: 'og:title', content: text(options.title) },
      { property: 'og:description', content: description },
      { property: 'og:type', content: options.type ?? 'website' },
      ...(image ? [{ property: 'og:image', content: image }] : []),
      { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
    ];
  };
}
