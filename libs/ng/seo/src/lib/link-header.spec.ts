import { buildLinkHeader } from './link-header';

describe('buildLinkHeader', () => {
  it('writes href, quoted rel, type and title', () => {
    expect(buildLinkHeader([{ href: '/.well-known/api-catalog', rel: 'api-catalog', type: 'application/linkset+json', title: 'APIs' }])).toBe(
      '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"; title="APIs"',
    );
  });

  it('joins several links and several relations', () => {
    expect(
      buildLinkHeader([
        { href: 'https://example.com/a', rel: ['alternate', 'author'] },
        { href: '/b', rel: 'next' },
      ]),
    ).toBe('<https://example.com/a>; rel="alternate author", </b>; rel="next"');
  });

  it('escapes quotes and backslashes in titles', () => {
    expect(buildLinkHeader([{ href: '/a', rel: 'x-y'.replace('x-y', 'help'), title: 'say "hi" \\ there' }])).toBe(
      '</a>; rel="help"; title="say \\"hi\\" \\\\ there"',
    );
  });

  it('sends non-ASCII titles as title* (RFC 8187)', () => {
    expect(buildLinkHeader([{ href: '/a', rel: 'help', title: "Größe (it's)" }])).toBe('</a>; rel="help"; title*=UTF-8\'\'Gr%C3%B6%C3%9Fe%20%28it%27s%29');
  });

  it('percent-encodes < and > in the href so they cannot end the target', () => {
    expect(buildLinkHeader([{ href: 'https://example.com/a>;rel=evil', rel: 'help' }])).toBe('<https://example.com/a%3E;rel=evil>; rel="help"');
  });

  it('accepts an absolute URL as extension relation', () => {
    expect(buildLinkHeader([{ href: '/a', rel: 'https://example.com/rel/foo' }])).toContain('rel="https://example.com/rel/foo"');
  });

  it.each([
    ['LF in title', { href: '/a', rel: 'help', title: 'a\nSet-Cookie: x=1' }],
    ['CR LF in href', { href: '/a\r\nX: 1', rel: 'help' }],
    ['NUL in title', { href: '/a', rel: 'help', title: 'a\u0000b' }],
    ['space in href', { href: '/a b', rel: 'help' }],
    ['relative href', { href: 'a/b', rel: 'help' }],
    ['protocol-relative href', { href: '//evil.test/a', rel: 'help' }],
    ['backslash href (read as //host)', { href: '/\\evil.test/a', rel: 'help' }],
    ['lone surrogate in title', { href: '/a', rel: 'help', title: 'a\uD800' }],
    ['javascript href', { href: 'javascript:alert(1)', rel: 'help' }],
    ['rel with parameter injection', { href: '/a', rel: 'help"; x="y' }],
    ['rel with comma', { href: '/a', rel: 'help, <https://evil.test>; rel="x' }],
    ['empty rel list', { href: '/a', rel: [] as string[] }],
    ['bad type', { href: '/a', rel: 'help', type: 'text/html"; x=y' }],
  ])('rejects %s', (_label, link) => {
    expect(() => buildLinkHeader([link])).toThrow(TypeError);
  });
});
