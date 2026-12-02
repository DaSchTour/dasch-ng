import { decideLocaleRedirect, isPagePath } from './locale-redirect';

const options = { locales: ['en', 'de', 'fr'], defaultLocale: 'en' };
const decide = (path: string, accept?: string, search = '') => decideLocaleRedirect(path, search, accept, options);

describe('isPagePath', () => {
  it.each([
    ['/', true],
    ['/about', true],
    ['/de/about/', true],
    ['/api/users', false],
    ['/api', false],
    ['/API/users', false],
    ['/assets/a', false],
    ['/_analog/pages', false],
    ['/.well-known/ai-catalog.json', false],
    ['/logo.svg', false],
    ['/a.b/c', true],
    ['//evil.example', false],
    ['/\\evil.example', false],
    ['about', false],
    ['/a\r\nb', false],
  ])('%s -> %s', (path, expected) => expect(isPagePath(path)).toBe(expected));

  it('adds custom exclusions', () => expect(isPagePath('/admin/x', { exclude: ['/admin/'] })).toBe(false));
});

describe('decideLocaleRedirect', () => {
  it('redirects to the best Accept-Language match with 302', () => {
    expect(decide('/about', 'de-AT,de;q=0.9,en;q=0.5')).toEqual({ status: 302, location: '/de/about' });
    expect(decide('/', 'fr;q=0.4, de;q=0.8')).toEqual({ status: 302, location: '/de' });
  });

  it('honours q values, ignores q=0 and wildcards, falls back to the default', () => {
    expect(decide('/a', 'en;q=0, fr;q=0.1')).toEqual({ status: 302, location: '/fr/a' });
    expect(decide('/a', '*')).toEqual({ status: 302, location: '/en/a' });
    expect(decide('/a', 'ja,zh;q=0.5')).toEqual({ status: 302, location: '/en/a' });
    expect(decide('/a')).toEqual({ status: 302, location: '/en/a' });
  });

  it('keeps the query string', () => {
    expect(decide('/a', 'de', '?x=1&y=2')).toEqual({ status: 302, location: '/de/a?x=1&y=2' });
    expect(decide('/a', 'de', '?')).toEqual({ status: 302, location: '/de/a' });
  });

  it('fixes the case of a prefix with 301', () => {
    expect(decide('/DE/about')).toEqual({ status: 301, location: '/de/about' });
    expect(decide('/De', undefined, '?a=1')).toEqual({ status: 301, location: '/de?a=1' });
    expect(decide('/EN/')).toEqual({ status: 301, location: '/en/' });
  });

  it('leaves correct prefixes and non-pages alone', () => {
    expect(decide('/de/about')).toBeNull();
    expect(decide('/de')).toBeNull();
    expect(decide('/api/x', 'de')).toBeNull();
    expect(decide('/favicon.ico', 'de')).toBeNull();
  });

  it('never produces a location outside the site', () => {
    expect(decide('//evil.example', 'de')).toBeNull();
    expect(decide('/\\evil.example', 'de')).toBeNull();
    expect(decide('/DE//evil')).toEqual({ status: 301, location: '/de//evil' });
    expect(decide('/a', 'de', '?x\r\nSet-Cookie: a=b')).toBeNull();
  });

  it('is stable: the result of a redirect needs no further redirect', () => {
    for (const path of ['/', '/a', '/DE/a', '/FR']) {
      const first = decide(path, 'de');
      expect(first && decide(first.location.split('?')[0], 'de')).toBeNull();
    }
  });

  it('rejects a default locale that is not configured', () => {
    expect(() => decideLocaleRedirect('/', '', undefined, { locales: ['en'], defaultLocale: 'de' })).toThrow();
  });
});
