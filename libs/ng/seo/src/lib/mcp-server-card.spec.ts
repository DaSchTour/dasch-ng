import { buildMcpServerCard, MCP_SERVER_CARD_SCHEMA } from './mcp-server-card';

const base = { name: 'com.example/docs', version: '1.0.0', description: 'Search the docs.' };

describe('buildMcpServerCard', () => {
  it('writes $schema, name, version and description (required by the schema)', () => {
    expect(buildMcpServerCard(base)).toEqual({ $schema: MCP_SERVER_CARD_SCHEMA, ...base });
  });

  it('writes optional parts and keeps remote and meta data as given', () => {
    const card = buildMcpServerCard({
      ...base,
      title: 'Docs',
      websiteUrl: 'https://example.com',
      repository: { url: 'https://github.com/example/docs', source: 'github' },
      icons: [{ src: 'https://example.com/i.png', mimeType: 'image/png', sizes: ['48x48'] }],
      remotes: [{ type: 'streamable-http', url: '{base}/mcp', variables: { base: { default: '' } }, supportedProtocolVersions: ['2025-06-18'] }],
      _meta: { 'com.example/x': { a: '' } },
    });
    expect(card['remotes']).toEqual([
      { type: 'streamable-http', url: '{base}/mcp', variables: { base: { default: '' } }, supportedProtocolVersions: ['2025-06-18'] },
    ]);
    expect(card['_meta']).toEqual({ 'com.example/x': { a: '' } });
    expect(card['title']).toBe('Docs');
  });

  it.each([
    ['name without slash', { name: 'docs' }],
    ['name with two slashes', { name: 'a/b/c' }],
    ['name with space', { name: 'com.example/do cs' }],
    ['version range', { version: '^1.2.0' }],
    ['wildcard version', { version: '1.x' }],
    ['empty description', { description: '' }],
    ['description over 100 characters', { description: 'x'.repeat(101) }],
    ['line break in description', { description: 'a\u0000' }],
    ['bad website', { websiteUrl: 'javascript:alert(1)' }],
    ['remote with ftp url', { remotes: [{ type: 'sse' as const, url: 'ftp://example.com/mcp' }] }],
    ['remote with line break', { remotes: [{ type: 'sse' as const, url: 'https://example.com/m\ncp' }] }],
    ['remote with unknown type', { remotes: [{ type: 'ws' as 'sse', url: 'https://example.com/mcp' }] }],
    ['icon with javascript src', { icons: [{ src: 'javascript:alert(1)' }] }],
  ])('rejects %s', (_label, override) => {
    expect(() => buildMcpServerCard({ ...base, ...override })).toThrow(TypeError);
  });

  it('accepts a prerelease version', () => {
    expect(buildMcpServerCard({ ...base, version: '2.1.0-alpha.1' })['version']).toBe('2.1.0-alpha.1');
  });
});
