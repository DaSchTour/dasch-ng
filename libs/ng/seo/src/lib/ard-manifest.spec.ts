import { ARD_ENTRY_TYPES, buildAiCatalog, buildArdManifest } from './ard-manifest';

const entry = { identifier: 'urn:air:example.com:mcp/docs', displayName: 'Docs', type: ARD_ENTRY_TYPES.mcpServerCard, url: '/mcp/server-card' };

describe('buildArdManifest', () => {
  it('writes the required fields and resolves paths', () => {
    expect(buildArdManifest({ origin: 'https://example.com', entries: [entry] })).toEqual({
      entries: [{ ...entry, url: 'https://example.com/mcp/server-card' }],
    });
  });

  it('writes optional fields only when present and keeps inline data untouched', () => {
    const out = buildArdManifest({
      origin: 'https://example.com',
      entries: [
        {
          identifier: 'urn:air:example.com:docs:skill',
          displayName: 'D',
          type: 'application/agent-skills+json',
          data: { empty: '', list: [] },
          representativeQueries: ['q1', 'q2'],
          updatedAt: new Date('2026-01-02T03:04:05Z'),
          metadata: { tier: 'free', flag: false },
        },
      ],
    });
    expect(out.entries[0]).toEqual({
      identifier: 'urn:air:example.com:docs:skill',
      displayName: 'D',
      type: 'application/agent-skills+json',
      representativeQueries: ['q1', 'q2'],
      updatedAt: '2026-01-02T03:04:05.000Z',
      data: { empty: '', list: [] },
      metadata: { tier: 'free', flag: false },
    });
  });

  it('keeps an empty entry list', () => {
    expect(buildArdManifest({ origin: 'https://example.com', entries: [] })).toEqual({ entries: [] });
  });

  it.each([
    ['both url and data', { ...entry, data: {} }],
    ['neither url nor data', { ...entry, url: undefined }],
    ['data as array', { ...entry, url: undefined, data: [] as unknown as Record<string, unknown> }],
    ['identifier without urn:air', { ...entry, identifier: 'https://example.com/x' }],
    ['identifier with space', { ...entry, identifier: 'urn:air:example.com:a b' }],
    ['identifier with line break', { ...entry, identifier: 'urn:air:example.com:a\nb' }],
    ['empty display name', { ...entry, displayName: '' }],
    ['missing display name', { ...entry, displayName: undefined as unknown as string }],
    ['javascript url', { ...entry, url: 'javascript:alert(1)' }],
    ['control character in description', { ...entry, description: 'a\u0007' }],
    ['invalid date', { ...entry, updatedAt: new Date('x') }],
  ])('rejects %s', (_label, e) => {
    expect(() => buildArdManifest({ origin: 'https://example.com', entries: [e] })).toThrow(TypeError);
  });
});

describe('buildAiCatalog', () => {
  const bare = { identifier: entry.identifier, type: entry.type, url: entry.url };

  it('requires specVersion and entries, and allows entries without displayName (AI Catalog v0.9)', () => {
    expect(buildAiCatalog({ origin: 'https://example.com', entries: [bare] })).toEqual({
      specVersion: '0.9',
      entries: [{ ...bare, url: 'https://example.com/mcp/server-card' }],
    });
  });

  it('accepts a spec version and an empty entry list', () => {
    expect(buildAiCatalog({ origin: 'https://example.com', entries: [], specVersion: '1.0' })).toEqual({ specVersion: '1.0', entries: [] });
  });

  it.each([
    ['bad specVersion', { specVersion: '1' }],
    ['specVersion with line break', { specVersion: '0.9\nx' }],
    ['bad origin', { origin: 'example.com' }],
    ['both url and data', { entries: [{ ...bare, data: {} }] }],
    ['bad identifier', { entries: [{ ...bare, identifier: 'x' }] }],
  ])('rejects %s', (_label, override) => {
    expect(() => buildAiCatalog({ origin: 'https://example.com', entries: [bare], ...override })).toThrow(TypeError);
  });
});
