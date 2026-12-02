import { hostRedirectMiddleware, linkHeaderMiddleware, localeRedirectMiddleware, notFoundHandler, securityHeadersMiddleware } from './middleware';
import { H3Event, defineEventHandler } from 'h3';
import { serve } from './test-utils';

const page = defineEventHandler(() => '<html></html>');

describe('linkHeaderMiddleware', () => {
  const links = [{ href: '/.well-known/api-catalog', rel: 'api-catalog' }];

  it('adds the header on pages only', async () => {
    const app = serve([linkHeaderMiddleware(links), page]);
    expect((await app('/about')).headers.get('link')).toBe('</.well-known/api-catalog>; rel="api-catalog"');
    expect((await app('/logo.svg')).headers.get('link')).toBeNull();
    expect((await app('/api/x')).headers.get('link')).toBeNull();
  });

  it('accepts a function and a custom page test', async () => {
    const app = serve([linkHeaderMiddleware(() => links, { isPage: (p) => p === '/only' }), page]);
    expect((await app('/only')).headers.get('link')).toContain('api-catalog');
    expect((await app('/other')).headers.get('link')).toBeNull();
  });

  it('validates fixed links at creation, so header injection fails early', () => {
    expect(() => linkHeaderMiddleware([{ href: '/x\r\nSet-Cookie: a=b', rel: 'a' }])).toThrow(TypeError);
  });
});

describe('securityHeadersMiddleware', () => {
  it('sends HSTS only over https', async () => {
    const app = serve([securityHeadersMiddleware(), page]);
    const secure = await app('/', { 'x-forwarded-proto': 'https' });
    expect(secure.headers.get('strict-transport-security')).toContain('max-age=');
    expect(secure.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(secure.headers.get('x-content-type-options')).toBe('nosniff');
    const plain = await app('/', { 'x-forwarded-proto': 'http' });
    expect(plain.headers.get('strict-transport-security')).toBeNull();
    expect(plain.headers.get('content-security-policy')).not.toBeNull();
  });

  it('accepts a function', async () => {
    const app = serve([securityHeadersMiddleware(() => ({ reportOnly: true })), page]);
    const res = await app('/', { 'x-forwarded-proto': 'https' });
    expect(res.headers.get('content-security-policy-report-only')).not.toBeNull();
    expect(res.headers.get('content-security-policy')).toBeNull();
  });

  it('rejects an invalid policy at creation', () => {
    expect(() => securityHeadersMiddleware({ extraSources: { 'img-src': ['a; script-src *'] } })).toThrow();
  });
});

describe('localeRedirectMiddleware', () => {
  const app = serve([localeRedirectMiddleware({ locales: ['en', 'de'], defaultLocale: 'en' }), page]);

  it('redirects by Accept-Language with 302 and Vary', async () => {
    const res = await app('/about?x=1', { 'accept-language': 'de-DE,de;q=0.9,en;q=0.5' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/de/about?x=1');
    expect(res.headers.get('vary')).toBe('Accept-Language');
    expect(res.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('fixes the prefix case with 301', async () => {
    const res = await app('/DE/about');
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('/de/about');
  });

  it('passes correct prefixes, assets and other methods through', async () => {
    expect((await app('/de/about')).status).toBe(200);
    expect((await app('/assets/a.css')).status).toBe(200);
    expect((await app('/about', {}, 'POST')).status).toBe(200);
  });

  it('never redirects to another host', async () => {
    for (const path of ['//evil.example', '//evil.example/a', '/\\evil.example', '/DE//evil.example/x']) {
      const res = await app(path, { 'accept-language': 'de' });
      const location = res.headers.get('location');
      expect(location === null || /^\/(en|de)(\/|$)/.test(location)).toBe(true);
    }
  });

  it('rejects a default locale that is not configured', () => {
    expect(() => localeRedirectMiddleware({ locales: ['en'], defaultLocale: 'de' })).toThrow();
  });
});

describe('hostRedirectMiddleware', () => {
  const app = serve([hostRedirectMiddleware({ from: ['www.example.com'], to: 'https://example.com/' }), page]);

  it('redirects the secondary host with 301 and keeps path and query', async () => {
    const res = await app('/a/b?x=1&y=2', { host: 'WWW.example.com' });
    expect(res.status).toBe(301);
    expect(res.headers.get('location')).toBe('https://example.com/a/b?x=1&y=2');
  });

  it('keeps the target host for paths that look like hosts', async () => {
    const res = await app('//evil.example/x', { host: 'www.example.com' });
    expect(res.headers.get('location')).toBe('https://example.com//evil.example/x');
  });

  it('refuses a request target that is not a path (absolute form), which would be glued onto the host', async () => {
    const event = new H3Event(
      { url: 'http://evil.example/x', method: 'GET', headers: { host: 'www.example.com' } } as unknown as H3Event['node']['req'],
      { statusCode: 200 } as H3Event['node']['res'],
    );
    const handler = hostRedirectMiddleware({ from: 'www.example.com', to: 'https://example.com' });
    expect(await handler(event)).toBe('Bad Request');
    expect(event.node.res.statusCode).toBe(400);
  });

  it('ignores the main host and unknown hosts', async () => {
    expect((await app('/a', { host: 'example.com' })).status).toBe(200);
    expect((await app('/a', { host: 'evil.example' })).status).toBe(200);
  });

  it('takes the target from configuration only', async () => {
    const res = await app('/', { host: 'www.example.com', 'x-forwarded-host': 'evil.example' });
    expect(res.headers.get('location')).toBe('https://example.com/');
  });

  it('rejects an invalid target at creation', () => {
    expect(() => hostRedirectMiddleware({ from: 'a.example', to: 'https://example.com/path' })).toThrow(TypeError);
  });
});

describe('notFoundHandler', () => {
  const app = serve([notFoundHandler(), page]);

  it.each([
    '/.well-known/unknown',
    '/.well-known/a/b',
    '/guide.md',
    '/x/../.well-known/y',
    '/%2e%2e/.well-known/y',
    '/.WELL-KNOWN/y',
    '/a/%2E%2E/b.MD',
    '//.well-known/y',
  ])('answers 404 for %s', async (path) => {
    const res = await app(path);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('Not Found');
  });

  it.each(['/', '/about', '/well-known/x', '/guide.md.html', '/.well-known'])('lets %s through', async (path) => {
    expect((await app(path)).status).toBe(200);
  });

  it('can be limited to one kind of path', async () => {
    const wellKnownOnly = serve([notFoundHandler({ paths: ['well-known'] }), page]);
    expect((await wellKnownOnly('/guide.md')).status).toBe(200);
    expect((await wellKnownOnly('/.well-known/x')).status).toBe(404);
  });

  it('answers 404 when the raw path starts in .well-known but normalizes elsewhere (a catch-all route has no next handler)', async () => {
    const event = new H3Event(
      { url: '/.well-known/%2e%2e/about', method: 'GET', headers: {} } as unknown as H3Event['node']['req'],
      { statusCode: 200, setHeader: () => undefined } as unknown as H3Event['node']['res'],
    );
    expect(await notFoundHandler({ paths: ['well-known'] })(event)).toBe('Not Found');
    expect(event.node.res.statusCode).toBe(404);
  });

  it('does not let a request path replace a specific route', async () => {
    const route = defineEventHandler((event) => (event.path === '/.well-known/known' ? 'known' : undefined));
    const res = await serve([route, notFoundHandler()])('/.well-known/known');
    expect(await res.text()).toBe('known');
  });
});
