import { oneLine, requiredLine, urlOrPath } from './validate';

/** Schema identifier of the index format this library writes (Agent Skills Discovery v0.2.0). */
export const AGENT_SKILLS_SCHEMA = 'https://schemas.agentskills.io/discovery/0.2.0/schema.json';

/** Where the index is served. */
export const AGENT_SKILLS_INDEX_PATH = '/.well-known/agent-skills/index.json';

export interface AgentSkillEntry {
  /** 1 to 64 characters: lowercase letters, digits and single hyphens, not at the start or end. */
  name: string;
  /** `skill-md` for a single `SKILL.md` file (default), `archive` for a `.tar.gz` or `.zip` with extra files. */
  type?: 'skill-md' | 'archive';
  /** What the skill does and when to use it. At most 1024 characters. */
  description: string;
  /** Absolute http(s) URL or a path starting with `/`, as the agent should fetch it. */
  url: string;
  /** `sha256:` plus 64 lowercase hex characters, from {@link sha256Digest} over the bytes you serve. */
  digest: string;
}

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;

/**
 * Builds the skills index for `/.well-known/agent-skills/index.json`
 * (draft: [Agent Skills Discovery](https://github.com/cloudflare/agent-skills-discovery-rfc), v0.2.0). Serve it as
 * `application/json`.
 *
 * @example
 * buildAgentSkillsIndex([{
 *   name: 'code-review',
 *   description: 'Review code for bugs and style.',
 *   url: '/.well-known/agent-skills/code-review/SKILL.md',
 *   digest: await sha256Digest(skillMarkdown),
 * }]);
 *
 * @throws TypeError for an invalid name, digest or URL, an empty or too long description, or control characters.
 */
export function buildAgentSkillsIndex(skills: readonly AgentSkillEntry[]): { $schema: string; skills: Record<string, string>[] } {
  const seen = new Set<string>();
  return {
    $schema: AGENT_SKILLS_SCHEMA,
    skills: skills.map((s) => {
      if (s.name.length > 64 || !NAME.test(s.name)) throw new TypeError(`Invalid skill name ${JSON.stringify(s.name)}`);
      if (seen.has(s.name)) throw new TypeError(`Duplicate skill name ${s.name}`);
      seen.add(s.name);
      const type = s.type ?? 'skill-md';
      if (type !== 'skill-md' && type !== 'archive') throw new TypeError(`Invalid skill type ${JSON.stringify(type)}`);
      const description = requiredLine(s.description, 'description');
      if ([...description].length > 1024) throw new TypeError('description must have at most 1024 characters');
      if (!DIGEST.test(s.digest)) throw new TypeError(`digest must be sha256:<64 lowercase hex>, got ${JSON.stringify(oneLine(String(s.digest), 'digest'))}`);
      return { name: s.name, type, description, url: urlOrPath(s.url, 'skill url'), digest: s.digest };
    }),
  };
}

/**
 * SHA-256 of the exact bytes you serve, as `sha256:<hex>` (Web Crypto, so it works in browsers, Node and edge runtimes).
 * A string is hashed as UTF-8. Hash the final bytes: a changed line ending or trailing newline changes the digest.
 */
export async function sha256Digest(content: string | Uint8Array | ArrayBuffer): Promise<string> {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return 'sha256:' + Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
}
