import { defineEventHandler, setResponseHeader, setResponseStatus } from 'h3';
import { markdownNegotiation } from './markdown-negotiation';
import { serve } from './test-utils';

const HTML = '<!doctype html><html><head><title>T</title></head><body><nav>menu</nav><main><h1>Hi</h1><a href="/x">x</a></main></body></html>';
const convert = (html: string) => html.replace(/<h1>(.*?)<\/h1>/, '# $1').replace(/<a href="(.*?)">(.*?)<\/a>/, '[$2]($1)');
const htmlPage = defineEventHandler((event) => {
  setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8');
  return HTML;
});

describe('markdownNegotiation', () => {
  const app = (options = {}, handler = htmlPage) => serve([handler], [markdownNegotiation({ convert, ...options })]);

  it('serves Markdown for Accept: text/markdown', async () => {
    const res = await app({ origin: 'https://example.com' })('/', { accept: 'text/markdown, text/html;q=0.8' });
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(res.headers.get('vary')).toBe('Accept');
    expect(Number(res.headers.get('x-markdown-tokens'))).toBeGreaterThan(0);
    expect(await res.text()).toBe('---\ntitle: "T"\n---\n\n# Hi[x](https://example.com/x)\n');
  });

  it('serves HTML otherwise, with Vary: Accept', async () => {
    for (const accept of ['text/html,*/*;q=0.8', 'text/html, text/markdown', '*/*', '']) {
      const res = await app()('/', accept ? { accept } : {});
      expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(res.headers.get('vary')).toBe('Accept');
      expect(await res.text()).toBe(HTML);
    }
  });

  it('keeps the status code', async () => {
    const notFound = defineEventHandler((event) => {
      setResponseStatus(event, 404);
      setResponseHeader(event, 'Content-Type', 'text/html');
      return HTML;
    });
    const res = await app({}, notFound)('/missing', { accept: 'text/markdown' });
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
  });

  it('does not touch other content types, and adds no Vary there', async () => {
    const json = defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'application/json');
      return '{"a":1}';
    });
    const res = await app({}, json)('/', { accept: 'text/markdown' });
    expect(await res.text()).toBe('{"a":1}');
    expect(res.headers.get('vary')).toBeNull();
  });

  it('does not convert POST requests', async () => {
    const res = await app()('/', { accept: 'text/markdown' }, 'POST');
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
  });

  it('does not duplicate an existing Vary: Accept', async () => {
    const page = defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'text/html');
      setResponseHeader(event, 'Vary', 'Accept, Cookie');
      return HTML;
    });
    expect((await app({}, page)('/')).headers.get('vary')).toBe('Accept, Cookie');
  });

  it('sends the HTML when the converter throws', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await app({
      convert: () => {
        throw new Error('boom');
      },
    })('/', { accept: 'text/markdown' });
    expect(await res.text()).toBe(HTML);
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    error.mockRestore();
  });

  it('ignores the Host header for absolute links', async () => {
    const res = await app({ origin: 'https://example.com' })('/', { accept: 'text/markdown', host: 'evil.example' });
    expect(await res.text()).toContain('(https://example.com/x)');
  });

  it('fails at startup for an invalid origin', () => {
    expect(() => markdownNegotiation({ convert, origin: 'not a url' })).toThrow(TypeError);
  });

  it('survives hostile HTML', async () => {
    const hostile = defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'text/html');
      return '<html><head><title>a: "b"\n---\nx: y</title></head><body><script>"</script><main>m</main>"</script></body></html>';
    });
    const res = await app({ convert: (h: string) => h.replace(/<[^>]+>/g, '') })('/', { accept: 'text/markdown' });
    const text = await (await app({ convert: (h: string) => h.replace(/<[^>]+>/g, '') }, hostile)('/', { accept: 'text/markdown' })).text();
    expect(res.status).toBe(200);
    expect(text.startsWith('---\ntitle: "a: \\"b\\" --- x: y"\n---\n')).toBe(true);
  });

  it('sniffs the body when the handler sets no Content-Type (h3 then sends HTML)', async () => {
    const res = await app(
      {},
      defineEventHandler(() => HTML),
    )('/', { accept: 'text/markdown' });
    expect(res.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
    expect(res.headers.get('vary')).toBe('Accept');
    expect(
      await (
        await app(
          {},
          defineEventHandler(() => 'plain text'),
        )('/', { accept: 'text/markdown' })
      ).text(),
    ).toBe('plain text');
  });

  it('sends bodies above 5 MB as HTML', async () => {
    const huge = defineEventHandler((event) => {
      setResponseHeader(event, 'Content-Type', 'text/html');
      return `<main>${'a'.repeat(5_000_000)}</main>`;
    });
    expect((await app({}, huge)('/', { accept: 'text/markdown' })).headers.get('content-type')).toBe('text/html');
  });
});
