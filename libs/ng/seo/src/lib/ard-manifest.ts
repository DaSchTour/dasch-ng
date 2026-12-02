import { compact } from './json-ld';
import { oneLine, originOf, requiredLine, resolveUrl, isoDate } from './validate';

/** Where an ARD manifest is served. */
export const ARD_MANIFEST_PATH = '/.well-known/ard.json';

/** Where an AI Catalog is served. The ARD spec calls this path the predecessor of {@link ARD_MANIFEST_PATH}. */
export const AI_CATALOG_PATH = '/.well-known/ai-catalog.json';

/** Media type of an AI Catalog. */
export const AI_CATALOG_CONTENT_TYPE = 'application/ai-catalog+json';

/** Media types the ARD and AI Catalog specs recommend for the usual kinds of entries. */
export const ARD_ENTRY_TYPES = {
  mcpServerCard: 'application/mcp-server-card+json',
  a2aAgentCard: 'application/a2a-agent-card+json',
  agentCard: 'application/agent-card+json',
  agentSkillMarkdown: 'application/agent-skills+md',
  agentSkillsJson: 'application/agent-skills+json',
  catalog: 'application/ai-catalog+json',
} as const;

export interface AiCatalogEntry {
  /** Domain-anchored URN: `urn:air:<publisher-domain>:<name>[:<kind>]`, for example `urn:air:example.com:docs/search`. */
  identifier: string;
  /** Human-readable name. Required in an ARD entry. In an AI Catalog entry leave it out when the artifact names itself. */
  displayName?: string;
  /** Media type of the artifact, for example {@link ARD_ENTRY_TYPES}`.mcpServerCard`. */
  type: string;
  /** Where the artifact lives. Absolute http(s) URL or a path (resolved against `origin`). Exactly one of `url` or `data`. */
  url?: string;
  /** The artifact itself, inline. Exactly one of `url` or `data`. */
  data?: Record<string, unknown>;
  description?: string;
  version?: string;
}

export interface ArdEntry extends AiCatalogEntry {
  displayName: string;
  /** Sample questions this resource answers. The spec recommends 2 to 5. */
  representativeQueries?: string[];
  /** Short tokens for filtering, such as `ForecastTool`. */
  capabilities?: string[];
  tags?: string[];
  updatedAt?: string | Date;
  /** Flat custom key-value pairs. */
  metadata?: Record<string, string | number | boolean | null>;
}

export interface ArdManifestOptions {
  /** Origin that serves the manifest. Used to resolve entry paths. */
  origin: string;
  entries: readonly ArdEntry[];
}

export interface AiCatalogOptions {
  /** Origin that serves the catalog. Used to resolve entry paths. */
  origin: string;
  entries: readonly AiCatalogEntry[];
  /** Version of the AI Catalog spec the document follows, `Major.Minor`. Default `0.9` (release candidate of 1.0). */
  specVersion?: string;
}

// Same pattern as the entry schema in the ARD spec.
const PART = "(?:[a-zA-Z0-9._~!$&'()*+,;=@/-]|%[0-9a-fA-F]{2})+";
const IDENTIFIER = new RegExp(`^urn:air:[a-zA-Z0-9.-]+:${PART}(:${PART})?$`);

const lines = (values: string[] | undefined, what: string) => values?.map((v) => requiredLine(v, what));

function mapEntries(origin: string, entries: readonly (AiCatalogEntry & Partial<ArdEntry>)[], needsName: boolean): Record<string, unknown>[] {
  return entries.map((e) => {
    if (!IDENTIFIER.test(e.identifier)) throw new TypeError(`identifier must look like urn:air:<domain>:<name>, got ${JSON.stringify(e.identifier)}`);
    if ((e.url === undefined) === (e.data === undefined)) throw new TypeError(`Entry ${e.identifier} needs exactly one of url or data`);
    if (e.data !== undefined && (typeof e.data !== 'object' || e.data === null || Array.isArray(e.data))) {
      throw new TypeError(`data of ${e.identifier} must be an object`);
    }
    if (needsName && e.displayName === undefined) throw new TypeError(`Entry ${e.identifier} needs a displayName`);
    const entry: Record<string, unknown> = compact({
      identifier: e.identifier,
      displayName: e.displayName === undefined ? undefined : requiredLine(e.displayName, 'displayName'),
      type: requiredLine(e.type, 'type'),
      url: e.url === undefined ? undefined : resolveUrl(origin, e.url, 'entry url'),
      description: e.description === undefined ? undefined : oneLine(e.description, 'description'),
      representativeQueries: lines(e.representativeQueries, 'representative query'),
      capabilities: lines(e.capabilities, 'capability'),
      tags: lines(e.tags, 'tag'),
      version: e.version === undefined ? undefined : requiredLine(e.version, 'version'),
      updatedAt: e.updatedAt === undefined ? undefined : isoDate(e.updatedAt, 'updatedAt'),
    });
    // Inline artifacts and metadata are the publisher's data: keep them exactly as given.
    if (e.data !== undefined) entry['data'] = e.data;
    if (e.metadata !== undefined) entry['metadata'] = e.metadata;
    return entry;
  });
}

/**
 * Builds an ARD manifest for `/.well-known/ard.json`: the document that lists the agentic resources of a domain
 * (MCP servers, agent cards, skills) so agents and registries can find them.
 *
 * Draft: [Agentic Resource Discovery](https://github.com/ards-project/ard-spec) v0.91, status "Proposal". Its
 * manifest has one required member, `entries`. Each entry needs `identifier`, `displayName`, `type` and exactly one of
 * `url` or `data`. `representativeQueries` (2 to 5 sample questions) is recommended, because it is what registries
 * index. The spec calls `/.well-known/ai-catalog.json` the predecessor of this path: see {@link buildAiCatalog}.
 *
 * @example
 * buildArdManifest({
 *   origin: 'https://example.com',
 *   entries: [{
 *     identifier: 'urn:air:example.com:mcp/docs',
 *     displayName: 'Docs search',
 *     type: ARD_ENTRY_TYPES.mcpServerCard,
 *     url: '/mcp/server-card',
 *     representativeQueries: ['find the setup guide', 'how do I reset my password'],
 *   }],
 * });
 *
 * @throws TypeError for an invalid origin, URL or identifier, a missing required field, both or neither of `url` and
 *   `data`, or control characters in a value.
 */
export function buildArdManifest(options: ArdManifestOptions): { entries: Record<string, unknown>[] } {
  return { entries: mapEntries(originOf(options.origin), options.entries, true) };
}

/**
 * Builds an AI Catalog for `/.well-known/ai-catalog.json` (media type {@link AI_CATALOG_CONTENT_TYPE}).
 *
 * Draft: [AI Catalog](https://github.com/Agent-Card/ai-catalog) v0.9, a release candidate for 1.0. It requires
 * `specVersion` and `entries`. An entry needs `identifier`, `type` and exactly one of `url` or `data`. `displayName` is
 * optional: leave it out when the artifact (such as an MCP server card) carries its own name. MCP clients still look
 * for this path, while newer ARD readers expect `/.well-known/ard.json`, so a site can serve both.
 * The spec also defines host info, signatures and extensions, which this builder does not write.
 *
 * @throws TypeError for an invalid origin, URL, identifier or `specVersion`, a missing required field, both or
 *   neither of `url` and `data`, or control characters in a value.
 */
export function buildAiCatalog(options: AiCatalogOptions): { specVersion: string; entries: Record<string, unknown>[] } {
  const specVersion = options.specVersion ?? '0.9';
  if (!/^\d+\.\d+$/.test(specVersion)) throw new TypeError(`specVersion must look like 0.9, got ${JSON.stringify(specVersion)}`);
  return { specVersion, entries: mapEntries(originOf(options.origin), options.entries, false) };
}
