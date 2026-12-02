import { buildRobotsTxt } from '@dasch-ng/seo';
import { agentSkillsIndexHandler, aiCatalogHandler, apiCatalogHandler, llmsTxtHandler, robotsTxtHandler, sitemapHandler, tdmRepHandler } from './documents';
import { defineSeoHandler } from './handler';
import { serve } from './test-utils';

const configured = { siteUrl: 'https://example.com' };
const allowed = { allowedHosts: ['example.com'] };

describe('defineSeoHandler', () => {
  const handler = (origin: object, extra = {}) =>
    defineSeoHandler({ contentType: 'text/plain; charset=utf-8', origin, build: ({ origin }) => `origin=${origin}`, ...extra });

  it('uses a configured origin, even when the Host header says something else', async () => {
    const res = await serve([handler(configured)])('/', { host: 'evil.example' });
    expect(await res.text()).toBe('origin=https://example.com');
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('public, max-age=3600');
    expect(res.headers.get('vary')).toBeNull();
  });

  it('derives the origin from an allowed host and then does not allow shared caching', async () => {
    const res = await serve([handler(allowed)])('/', { host: 'Example.com', 'x-forwarded-proto': 'http' });
    expect(await res.text()).toBe('origin=http://example.com');
    expect(res.headers.get('cache-control')).toBe('private, no-cache');
    expect(res.headers.get('vary')).toBe('Host, X-Forwarded-Proto');
  });

  it.each([['evil.example'], ['example.com@evil.example'], ['example.com/evil'], ['']])('answers 500 without details for host %j', async (host) => {
    const res = await serve([handler(allowed)])('/', { host });
    expect(res.status).toBe(500);
    expect(await res.text()).toBe('Internal Server Error');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('rejects a bad siteUrl or cacheSeconds at creation', () => {
    expect(() => handler({ siteUrl: '' })).toThrow(TypeError);
    expect(() => handler({ siteUrl: 'https://example.com/path' })).toThrow(TypeError);
    expect(() => handler(configured, { cacheSeconds: -1 })).toThrow(RangeError);
  });

  it('answers 500 when neither siteUrl nor allowedHosts is set', async () => {
    expect((await serve([handler({})])('/', { host: 'example.com' })).status).toBe(500);
  });

  it('serializes objects as JSON, adds CORS and a custom max-age on request', async () => {
    const h = defineSeoHandler({
      contentType: 'application/json',
      origin: configured,
      cors: true,
      cacheSeconds: 60,
      build: async ({ origin }) => ({ origin }),
    });
    const res = await serve([h])('/');
    expect(JSON.parse(await res.text())).toEqual({ origin: 'https://example.com' });
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
  });

  it('sends no CORS header by default', async () => {
    expect((await serve([handler(configured)])('/')).headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('named handlers', () => {
  it('robots.txt: absolute sitemap URLs from the configured origin', async () => {
    const res = await serve([robotsTxtHandler({ origin: configured, sitemapPaths: ['/sitemap.xml'] })])('/robots.txt');
    expect(await res.text()).toBe(buildRobotsTxt({ sitemaps: ['https://example.com/sitemap.xml'] }));
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  });

  it('robots.txt: rejects a sitemap path that could leave the site', () => {
    expect(() => robotsTxtHandler({ origin: configured, sitemapPaths: ['//evil.example/s.xml'] })).toThrow(TypeError);
    expect(() => robotsTxtHandler({ origin: configured, sitemapPaths: ['https://evil.example/s.xml'] })).toThrow(TypeError);
  });

  it('sitemap.xml: static and async entries, XML content type', async () => {
    const res = await serve([sitemapHandler(configured, async ({ origin }) => [{ loc: `${origin}/a?x=1&y=2` }])])('/sitemap.xml');
    expect(res.headers.get('content-type')).toBe('application/xml; charset=utf-8');
    expect(await res.text()).toContain('<loc>https://example.com/a?x=1&amp;y=2</loc>');
  });

  it('llms.txt: adds the origin', async () => {
    const res = await serve([llmsTxtHandler(configured, { title: 'Example', sections: [{ title: 'Docs', links: [{ title: 'Guide', url: '/guide.md' }] }] })])(
      '/llms.txt',
    );
    expect(await res.text()).toContain('[Guide](https://example.com/guide.md)');
  });

  it('api-catalog: linkset content type and CORS', async () => {
    const res = await serve([apiCatalogHandler(configured, [{ href: '/api/v1' }])])('/.well-known/api-catalog');
    expect(res.headers.get('content-type')).toContain('application/linkset+json');
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(JSON.parse(await res.text()).linkset[0].anchor).toBe('https://example.com/.well-known/api-catalog');
  });

  it('ai-catalog, agent skills and tdmrep serve valid JSON', async () => {
    const ai = await serve([
      aiCatalogHandler(configured, [
        { identifier: 'urn:air:example.com:docs', displayName: 'Docs', type: 'application/mcp-server-card+json', url: '/mcp/card' },
      ]),
    ])('/');
    expect(JSON.parse(await ai.text()).entries[0].url).toBe('https://example.com/mcp/card');
    expect(ai.headers.get('content-type')).toBe('application/ai-catalog+json');
    const skills = await serve([
      agentSkillsIndexHandler(configured, [{ name: 'review', description: 'Review code.', url: '/s/SKILL.md', digest: `sha256:${'a'.repeat(64)}` }]),
    ])('/');
    expect(JSON.parse(await skills.text()).skills).toHaveLength(1);
    const tdm = await serve([tdmRepHandler(configured, [{ location: '/', reserved: true }])])('/');
    expect(JSON.parse(await tdm.text())).toEqual([{ location: '/', 'tdm-reservation': 1 }]);
    expect(tdm.headers.get('content-type')).toBe('application/json; charset=utf-8');
  });
});
