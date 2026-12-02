import { buildLlmsTxt } from './llms-txt';

describe('buildLlmsTxt', () => {
  it('writes title, summary, details and sections in order (llmstxt.org)', () => {
    const out = buildLlmsTxt({
      origin: 'https://example.com',
      title: 'Example',
      summary: 'Example sells widgets.',
      details: ['Some detail.\n\n### Sub heading\n\nMore.'],
      sections: [
        {
          title: 'Docs',
          summary: 'Start here.',
          links: [
            { title: 'Guide', url: '/guide.md', description: 'Getting started' },
            { title: 'API', url: 'https://example.com/api' },
          ],
        },
        { title: 'Optional', links: [{ title: 'Blog', url: '/blog' }] },
      ],
    });
    expect(out).toBe(
      '# Example\n\n> Example sells widgets.\n\nSome detail.\n\n### Sub heading\n\nMore.\n\n' +
        '## Docs\n\nStart here.\n\n- [Guide](https://example.com/guide.md): Getting started\n- [API](https://example.com/api)\n\n' +
        '## Optional\n\n- [Blog](https://example.com/blog)\n',
    );
  });

  it('only needs the H1', () => {
    expect(buildLlmsTxt({ origin: 'https://example.com', title: 'Example' })).toBe('# Example\n');
  });

  it('collapses line breaks in one-liners so no heading or list item can be injected', () => {
    const out = buildLlmsTxt({
      origin: 'https://example.com',
      title: 'Ex\n## Evil',
      summary: 'a\r\n- [x](https://evil.test)',
      sections: [{ title: 'S', links: [{ title: 'T\n- [x](y)', url: '/a', description: 'd\n## H' }] }],
    });
    expect(out.split('\n').filter((l) => l.startsWith('#'))).toEqual(['# Ex ## Evil', '## S']);
    expect(out.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(1);
  });

  it('escapes Markdown in link titles and URLs', () => {
    const out = buildLlmsTxt({
      origin: 'https://example.com',
      title: 'E',
      sections: [{ title: 'S', links: [{ title: 'a [b] \\ c', url: 'https://example.com/x_(y)' }] }],
    });
    expect(out).toContain('- [a \\[b\\] \\\\ c](https://example.com/x_%28y%29)');
  });

  it.each([
    ['bad origin', { origin: 'example.com' }],
    ['origin with path', { origin: 'https://example.com/docs' }],
    ['empty title', { title: ' ' }],
    ['control character in title', { title: 'a\u0000b' }],
    ['H1 in details', { details: ['ok\n# Another'] }],
    ['indented H2 in details', { details: ['ok\n   ## Sneaky'] }],
    ['setext heading in details', { details: ['Sneaky\n======'] }],
    ['H2 in details', { details: ['## Sneaky'] }],
    ['javascript link', { sections: [{ title: 'S', links: [{ title: 'x', url: 'javascript:alert(1)' }] }] }],
    ['protocol-relative link', { sections: [{ title: 'S', links: [{ title: 'x', url: '//evil.test' }] }] }],
    ['link with space', { sections: [{ title: 'S', links: [{ title: 'x', url: '/a b' }] }] }],
  ])('rejects %s', (_label, override) => {
    expect(() => buildLlmsTxt({ origin: 'https://example.com', title: 'T', ...override })).toThrow(TypeError);
  });
});
