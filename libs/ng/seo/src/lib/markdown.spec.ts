import { estimateTokens, htmlToMarkdownDocument, isHtmlDocument, prefersMarkdown } from './markdown';

describe('prefersMarkdown', () => {
  it.each([
    ['text/markdown', true],
    ['text/markdown, text/html;q=0.8', true],
    ['TEXT/Markdown;q=0.9, text/html;q=0.5', true],
    ['text/html, text/markdown', false],
    ['text/html,application/xhtml+xml,*/*;q=0.8', false],
    ['*/*', false],
    ['text/markdown;q=0', false],
    ['text/markdown;q=abc', false],
    ['', false],
    [undefined, false],
    [null, false],
  ])('%s -> %s', (accept, expected) => {
    expect(prefersMarkdown(accept)).toBe(expected);
  });
});

describe('isHtmlDocument', () => {
  it.each([
    ['<p>x</p>', 'text/html; charset=utf-8', true],
    ['x', 'application/xhtml+xml', true],
    ['<!DOCTYPE html><html>', 'application/json', false],
    ['{}', 'text/htmlx', false],
    ['  <!doctype html><html>', undefined, true],
    ['<html lang="en">', null, true],
    ['<p>fragment</p>', undefined, false],
  ])('%s (%s) -> %s', (body, type, expected) => expect(isHtmlDocument(body, type)).toBe(expected));
});

describe('estimateTokens', () => {
  it('counts about four characters per token', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });
});

describe('htmlToMarkdownDocument', () => {
  const convert = (html: string) => html.replace(/<[^>]+>/g, '').trim();
  const page = (head: string, body: string) => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;

  it('adds front matter from the head and converts <main>', () => {
    const out = htmlToMarkdownDocument(
      page(
        '<title>Hello &amp; welcome</title><meta name="description" content="A page"><link rel="canonical" href="https://example.com/a">',
        '<nav>Menu</nav><main><h1>Hi</h1></main><footer>Foot</footer>',
      ),
      { convert },
    );
    expect(out).toBe('---\ntitle: "Hello & welcome"\ndescription: "A page"\ncanonical: "https://example.com/a"\n---\n\nHi\n');
  });

  it('falls back to <body> and skips front matter when the head has nothing', () => {
    expect(htmlToMarkdownDocument(page('', '<p>Body</p>'), { convert })).toBe('Body\n');
  });

  it('quotes special characters so front matter cannot be broken', () => {
    const out = htmlToMarkdownDocument(page('<title>a: b\n---\n# x "q" \\</title><meta name="description" content=\'--- injected: yes\'>', '<main>x</main>'), {
      convert,
    });
    const [, front] = out.split('---\n');
    expect(front.split('\n').filter(Boolean)).toHaveLength(2);
    expect(out).toContain('title: "a: b --- # x \\"q\\" \\\\"');
    expect(out).toContain('description: "--- injected: yes"');
  });

  it('drops a canonical that is not http(s)', () => {
    expect(htmlToMarkdownDocument(page('<link rel="canonical" href="javascript:alert(1)">', 'x'), { convert })).not.toContain('canonical');
  });

  it('ignores scripts and comments, also when they contain closing tags', () => {
    const html = page('', '<!-- <main>fake</main> --><script>var a = "</main>";</script><main>Real</main>');
    expect(htmlToMarkdownDocument(html, { convert })).toBe('Real\n');
  });

  it('makes root-relative links absolute with an origin, and only those', () => {
    const md = () => `[a](/guide) ![i](/img.png) [b](https://other.example/x) [c](//cdn.example/x) [d](#top)`;
    const out = htmlToMarkdownDocument(page('', '<main>x</main>'), { convert: md, origin: 'https://example.com/' });
    expect(out).toBe('[a](https://example.com/guide) ![i](https://example.com/img.png) [b](https://other.example/x) [c](//cdn.example/x) [d](#top)\n');
  });

  it('rejects an invalid origin', () => {
    expect(() => htmlToMarkdownDocument('<p>x</p>', { convert, origin: 'javascript:alert(1)' })).toThrow(TypeError);
  });

  it.each([
    ['unterminated comments', '<!--'],
    ['unterminated scripts', '<script>'],
    ['unterminated templates', '<template '],
    ['unclosed main elements', '<main>'],
    ['unclosed head elements', '<head>'],
    ['unclosed titles', '<head><title>'],
    ['unterminated meta tags', '<head><meta '],
  ])('handles %s in linear time', (_name, piece) => {
    const html = piece.repeat(Math.ceil(300_000 / piece.length));
    const start = performance.now();
    htmlToMarkdownDocument(html, { convert: (h) => h });
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it('uses the last </main> and the whole body of an unclosed <body>', () => {
    expect(htmlToMarkdownDocument('<main>a</main>b<main>c</main>', { convert: (h) => h })).toBe('a</main>b<main>c\n');
    expect(htmlToMarkdownDocument('<head><title>T</title></head><body>x', { convert: (h) => h })).toBe('---\ntitle: "T"\n---\n\nx\n');
  });
});
