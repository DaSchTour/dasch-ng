import { API_CATALOG_CONTENT_TYPE, buildApiCatalog } from './api-catalog';

describe('buildApiCatalog', () => {
  it('lists the APIs as items of the catalog and adds metadata per API (RFC 9727, RFC 9264)', () => {
    const catalog = buildApiCatalog({
      origin: 'https://example.com',
      apis: [
        {
          href: '/api/v1',
          title: 'Orders',
          serviceDesc: { href: '/api/v1/openapi.json', type: 'application/json' },
          serviceDoc: '/docs/orders',
          status: 'https://status.example.com/orders',
          relations: { 'service-meta': [{ href: '/meta' }] },
        },
        { href: 'https://api.example.com/v2' },
      ],
    });
    expect(catalog).toEqual({
      linkset: [
        {
          anchor: 'https://example.com/.well-known/api-catalog',
          item: [{ href: 'https://example.com/api/v1', title: 'Orders' }, { href: 'https://api.example.com/v2' }],
        },
        {
          anchor: 'https://example.com/api/v1',
          'service-desc': [{ href: 'https://example.com/api/v1/openapi.json', type: 'application/json' }],
          'service-doc': [{ href: 'https://example.com/docs/orders' }],
          status: [{ href: 'https://status.example.com/orders' }],
          'service-meta': [{ href: 'https://example.com/meta' }],
        },
      ],
    });
    // Every relation value is an array of objects with href, as RFC 9264 requires.
    for (const ctx of catalog.linkset) for (const [k, v] of Object.entries(ctx)) if (k !== 'anchor') expect(Array.isArray(v)).toBe(true);
  });

  it('uses the linkset media type with the RFC 9727 profile', () => {
    expect(API_CATALOG_CONTENT_TYPE).toBe('application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"');
  });

  it('still has an item list for no APIs', () => {
    expect(buildApiCatalog({ origin: 'https://example.com', apis: [] }).linkset[0]['item']).toEqual([]);
  });

  it.each([
    ['bad origin', 'https://example.com/x', [{ href: '/a' }]],
    ['bad api href', 'https://example.com', [{ href: 'ftp://x.test/a' }]],
    ['line break in href', 'https://example.com', [{ href: '/a\nb' }]],
    ['bad relation', 'https://example.com', [{ href: '/a', relations: { 'Bad Rel': [{ href: '/b' }] } }]],
    ['anchor as relation', 'https://example.com', [{ href: '/a', relations: { anchor: '/b' } }]],
    ['line break in title', 'https://example.com', [{ href: '/a', serviceDoc: { href: '/b', title: 'x\u0000' } }]],
  ])('rejects %s', (_label, origin, apis) => {
    expect(() => buildApiCatalog({ origin, apis })).toThrow(TypeError);
  });
});
