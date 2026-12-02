import { checkRelation, oneLine, originOf, resolveUrl } from './validate';

/** Media type of an API catalog, with the profile RFC 9727 recommends. Use it as the `Content-Type` header. */
export const API_CATALOG_CONTENT_TYPE = 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

/** Where an API catalog is served: `/.well-known/api-catalog`. */
export const API_CATALOG_PATH = '/.well-known/api-catalog';

/** A link target inside a linkset ([RFC 9264](https://www.rfc-editor.org/rfc/rfc9264)). */
export interface LinksetTarget {
  /** Absolute http(s) URL or a path starting with `/`. */
  href: string;
  type?: string;
  title?: string;
  hreflang?: string[];
}

export interface ApiCatalogApi {
  /** The API endpoint. Absolute http(s) URL or a path starting with `/`. */
  href: string;
  title?: string;
  /** Machine-readable description (for example an OpenAPI document): `service-desc`. */
  serviceDesc?: LinksetTarget | string;
  /** Human-readable documentation: `service-doc`. */
  serviceDoc?: LinksetTarget | string;
  /** Status or health endpoint: `status`. */
  status?: LinksetTarget | string;
  /** Any other relation, keyed by relation name (for example `service-meta`) or absolute URL. */
  relations?: Record<string, LinksetTarget | LinksetTarget[] | string>;
}

export interface ApiCatalogOptions {
  /** Origin that serves the catalog, such as `https://example.com`. */
  origin: string;
  apis: readonly ApiCatalogApi[];
}

function targets(origin: string, value: LinksetTarget | LinksetTarget[] | string, what: string) {
  return (Array.isArray(value) ? value : [value]).map((t) => {
    const target = typeof t === 'string' ? { href: t } : t;
    const out: Record<string, unknown> = { href: resolveUrl(origin, target.href, `${what} href`) };
    if (target.type !== undefined) out['type'] = oneLine(target.type, `${what} type`);
    if (target.title !== undefined) out['title'] = oneLine(target.title, `${what} title`);
    if (target.hreflang?.length) out['hreflang'] = target.hreflang.map((l) => oneLine(l, `${what} hreflang`));
    return out;
  });
}

/**
 * Builds an API catalog for `/.well-known/api-catalog`
 * ([RFC 9727](https://www.rfc-editor.org/rfc/rfc9727)) as a linkset in JSON
 * ([RFC 9264](https://www.rfc-editor.org/rfc/rfc9264)).
 *
 * The first linkset entry lists every API as an `item` of the catalog. Each API with metadata (`service-desc`,
 * `service-doc`, `status` or other relations) gets its own entry anchored at the API. Serve the result with
 * {@link API_CATALOG_CONTENT_TYPE} and answer `HEAD` with a `Link` header that has `rel="api-catalog"`
 * (see `buildLinkHeader`).
 *
 * @example
 * buildApiCatalog({
 *   origin: 'https://example.com',
 *   apis: [{ href: '/api/v1', serviceDesc: { href: '/api/v1/openapi.json', type: 'application/json' }, serviceDoc: '/docs' }],
 * });
 *
 * @throws TypeError for an invalid origin, URL or relation name, or control characters in a value.
 */
export function buildApiCatalog(options: ApiCatalogOptions): { linkset: Record<string, unknown>[] } {
  const origin = originOf(options.origin);
  const linkset: Record<string, unknown>[] = [
    { anchor: origin + API_CATALOG_PATH, item: options.apis.map((api) => targets(origin, { href: api.href, title: api.title }, 'api')[0]) },
  ];
  for (const api of options.apis) {
    const anchor = resolveUrl(origin, api.href, 'api href');
    const entry: Record<string, unknown> = { anchor };
    const known: [string, LinksetTarget | LinksetTarget[] | string | undefined][] = [
      ['service-desc', api.serviceDesc],
      ['service-doc', api.serviceDoc],
      ['status', api.status],
      ...Object.entries(api.relations ?? {}),
    ];
    for (const [rel, value] of known) {
      if (value === undefined) continue;
      if (rel === 'anchor') throw new TypeError('"anchor" is not a relation');
      entry[checkRelation(rel)] = targets(origin, value, rel);
    }
    if (Object.keys(entry).length > 1) linkset.push(entry);
  }
  return { linkset };
}
