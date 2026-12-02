import { AGENT_SKILLS_SCHEMA, buildAgentSkillsIndex, sha256Digest } from './agent-skills';

const digest = 'sha256:' + 'a'.repeat(64);
const skill = { name: 'code-review', description: 'Review code.', url: '/.well-known/agent-skills/code-review/SKILL.md', digest };

describe('sha256Digest', () => {
  it('matches known SHA-256 values', async () => {
    expect(await sha256Digest('')).toBe('sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(await sha256Digest('abc')).toBe('sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('hashes strings as UTF-8 bytes and accepts bytes', async () => {
    expect(await sha256Digest(new TextEncoder().encode('Größe'))).toBe(await sha256Digest('Größe'));
    expect(await sha256Digest(new Uint8Array([0x61, 0x62, 0x63]))).toBe(await sha256Digest('abc'));
  });
});

describe('buildAgentSkillsIndex', () => {
  it('writes $schema and the five required fields per skill (Agent Skills Discovery v0.2.0)', () => {
    expect(buildAgentSkillsIndex([skill, { ...skill, name: 'wrangler', type: 'archive', url: 'https://cdn.example.com/w.tar.gz' }])).toEqual({
      $schema: AGENT_SKILLS_SCHEMA,
      skills: [
        { name: 'code-review', type: 'skill-md', description: 'Review code.', url: '/.well-known/agent-skills/code-review/SKILL.md', digest },
        { name: 'wrangler', type: 'archive', description: 'Review code.', url: 'https://cdn.example.com/w.tar.gz', digest },
      ],
    });
  });

  it.each([
    ['uppercase name', { name: 'Code' }],
    ['leading hyphen', { name: '-code' }],
    ['trailing hyphen', { name: 'code-' }],
    ['double hyphen', { name: 'co--de' }],
    ['name over 64 characters', { name: 'a'.repeat(65) }],
    ['path traversal name', { name: '../x' }],
    ['unknown type', { type: 'zip' as 'archive' }],
    ['empty description', { description: '  ' }],
    ['description over 1024 characters', { description: 'x'.repeat(1025) }],
    ['uppercase digest', { digest: 'sha256:' + 'A'.repeat(64) }],
    ['short digest', { digest: 'sha256:abc' }],
    ['digest with line break', { digest: digest + '\nX: 1' }],
    ['relative url', { url: 'a/b.md' }],
    ['url with space', { url: '/a b.md' }],
  ])('rejects %s', (_label, override) => {
    expect(() => buildAgentSkillsIndex([{ ...skill, ...override }])).toThrow(TypeError);
  });

  it('rejects duplicate names', () => {
    expect(() => buildAgentSkillsIndex([skill, skill])).toThrow(/Duplicate/);
  });
});
