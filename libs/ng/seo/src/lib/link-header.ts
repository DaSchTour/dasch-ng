import { checkRelation, requiredLine, urlOrPath } from './validate';

/** One link: a target plus the relation(s) it has to the current resource. */
export interface HttpLink {
  /** Absolute http(s) URL or a path starting with `/`. */
  href: string;
  /** Relation type, for example `api-catalog`, or several of them. Extension relations are absolute URLs. */
  rel: string | readonly string[];
  /** Media type hint, for example `application/json`. */
  type?: string;
  title?: string;
}

const MEDIA_TYPE = /^[A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+$/;

function quote(value: string): string {
  return `"${value.replace(/[\\"]/g, '\\$&')}"`;
}

// RFC 8187 attr-char: letters, digits and !#$&+-.^_`|~. encodeURIComponent keeps ! ' ( ) * unescaped as well.
function encode8187(value: string): string {
  if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value)) throw new TypeError('Link title must be well-formed Unicode');
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Builds the value of an HTTP `Link` header ([RFC 8288](https://www.rfc-editor.org/rfc/rfc8288)).
 *
 * Parameters are quoted and escaped. A title with characters outside ASCII is sent as `title*`
 * ([RFC 8187](https://www.rfc-editor.org/rfc/rfc8187)), because header values are ASCII. Every part is validated, so
 * values from configuration or user input cannot add parameters, links or header lines.
 *
 * @example
 * buildLinkHeader([{ href: '/.well-known/api-catalog', rel: 'api-catalog', type: 'application/linkset+json' }]);
 * // '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"'
 *
 * @throws TypeError for a `href`, `rel`, `type` or `title` with control characters (including line breaks),
 *   a `href` with whitespace or that is not an absolute http(s) URL or a path (`<` and `>` end up percent-encoded), or an
 *   invalid relation or media type.
 */
export function buildLinkHeader(links: readonly HttpLink[]): string {
  return links
    .map((link) => {
      const href = urlOrPath(link.href, 'Link href');
      if (/[<>]/.test(href)) throw new TypeError(`Link href must not contain "<" or ">", got ${JSON.stringify(link.href)}`);
      const rels = (typeof link.rel === 'string' ? [link.rel] : link.rel).map((r) => checkRelation(r));
      if (rels.length === 0) throw new TypeError('Link needs at least one rel');
      let out = `<${href}>; rel=${quote(rels.join(' '))}`;
      if (link.type !== undefined) {
        if (!MEDIA_TYPE.test(link.type)) throw new TypeError(`Link type must be a media type such as application/json, got ${JSON.stringify(link.type)}`);
        out += `; type=${quote(link.type)}`;
      }
      if (link.title !== undefined) {
        // eslint-disable-next-line no-control-regex
        if (/[\u0000-\u001F\u007F]/.test(link.title)) throw new TypeError('Link title must not contain control characters or line breaks');
        const title = requiredLine(link.title, 'Link title');

        out += /^[ -~]*$/.test(title) ? `; title=${quote(title)}` : `; title*=UTF-8''${encode8187(title)}`;
      }
      return out;
    })
    .join(', ');
}
