import { compact } from './json-ld';
import { httpUrl, requiredLine } from './validate';

/** Schema identifier written into every card. */
export const MCP_SERVER_CARD_SCHEMA = 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json';

/** Media type of a server card. Serve the card with it, and use it as `type` of an ARD entry. */
export const MCP_SERVER_CARD_CONTENT_TYPE = 'application/mcp-server-card+json';

/** A value a client may ask the user for, used for URL variables and header values. */
export interface McpCardInput {
  description?: string;
  isRequired?: boolean;
  isSecret?: boolean;
  format?: 'string' | 'number' | 'boolean' | 'filepath';
  default?: string;
  placeholder?: string;
  value?: string;
  choices?: string[];
}

export interface McpCardRemote {
  type: 'streamable-http' | 'sse';
  /** Absolute http(s) URL. May contain `{variable}` placeholders defined in `variables`, and may start with one. */
  url: string;
  headers?: (McpCardInput & { name: string; variables?: Record<string, McpCardInput> })[];
  variables?: Record<string, McpCardInput>;
  /** MCP protocol versions this endpoint speaks, for example `['2025-06-18']`. */
  supportedProtocolVersions?: string[];
}

export interface McpServerCardOptions {
  /** Reverse-DNS name with exactly one slash, for example `com.example/docs`. */
  name: string;
  /** Version of the server. A range such as `^1.2.0` is rejected. */
  version: string;
  /** What the server does, 1 to 100 characters. */
  description: string;
  title?: string;
  websiteUrl?: string;
  repository?: { url: string; source: string; subfolder?: string; id?: string };
  icons?: { src: string; mimeType?: string; sizes?: string[]; theme?: 'light' | 'dark' }[];
  remotes?: McpCardRemote[];
  /** Vendor data under reverse-DNS keys. Passed through unchanged. */
  _meta?: Record<string, unknown>;
}

const NAME = /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/;
const VERSION_RANGE = /^[\^~<>=]|(^|\.)[xX*]$|\s|\|\|/;
const REMOTE_URL = /^(https?:\/\/[^\s]+|\{[a-zA-Z_][a-zA-Z0-9_]*\}[^\s]*)$/;

function length(value: string, what: string, max: number): string {
  const text = requiredLine(value, what);
  if ([...text].length > max) throw new TypeError(`${what} must have at most ${max} characters`);
  return text;
}

/**
 * Builds an MCP Server Card: a static JSON document that tells clients how to connect to a remote MCP server
 * (name, version, endpoints, protocol versions), so they need no manual setup.
 *
 * Draft: the Server Card extension ([SEP-2127](https://modelcontextprotocol.io/seps/2127-mcp-server-cards),
 * [schema](https://github.com/modelcontextprotocol/experimental-ext-server-card)). The format is still an
 * experimental extension. The spec does not fix a path: the recommended location is `<your streamable-http URL>/server-card`
 * (for example `https://example.com/mcp/server-card`), and clients learn it from an AI Catalog or ARD manifest entry
 * (see `buildAiCatalog`, `buildArdManifest`), not from a fixed well-known URL. Cards must not hold secrets, and they list no tools.
 *
 * @example
 * buildMcpServerCard({
 *   name: 'com.example/docs',
 *   version: '1.0.0',
 *   description: 'Search the Example documentation.',
 *   remotes: [{ type: 'streamable-http', url: 'https://example.com/mcp' }],
 * });
 *
 * @throws TypeError for an invalid name, version range, empty or too long text, invalid URL, or control characters.
 */
export function buildMcpServerCard(options: McpServerCardOptions): Record<string, unknown> {
  if (options.name.length < 3 || options.name.length > 200 || !NAME.test(options.name)) {
    throw new TypeError(`name must look like com.example/server, got ${JSON.stringify(options.name)}`);
  }
  const version = length(options.version, 'version', 255);
  if (VERSION_RANGE.test(version)) throw new TypeError(`version must be one version, not a range, got ${JSON.stringify(version)}`);
  const card: Record<string, unknown> = compact({
    $schema: MCP_SERVER_CARD_SCHEMA,
    name: options.name,
    version,
    description: length(options.description, 'description', 100),
    title: options.title === undefined ? undefined : length(options.title, 'title', 100),
    websiteUrl: options.websiteUrl === undefined ? undefined : httpUrl(options.websiteUrl, 'websiteUrl'),
  });
  if (options.repository) {
    card['repository'] = {
      ...options.repository,
      url: httpUrl(options.repository.url, 'repository url'),
      source: requiredLine(options.repository.source, 'repository source'),
    };
  }
  if (options.icons?.length) {
    card['icons'] = options.icons.map((i) => ({ ...i, src: i.src.startsWith('data:image/') ? requiredLine(i.src, 'icon src') : httpUrl(i.src, 'icon src') }));
  }
  if (options.remotes?.length) {
    card['remotes'] = options.remotes.map((r) => {
      if (r.type !== 'streamable-http' && r.type !== 'sse') throw new TypeError(`Invalid remote type ${JSON.stringify(r.type)}`);
      // eslint-disable-next-line no-control-regex
      if (!REMOTE_URL.test(r.url) || /[\u0000-\u001F\u007F]/.test(r.url)) throw new TypeError(`Invalid remote url ${JSON.stringify(r.url)}`);
      if (!r.url.startsWith('{')) httpUrl(r.url.replace(/\{[^}]*\}/g, 'x'), 'remote url');
      return { ...r };
    });
  }
  // Variable defaults, header values and vendor data are the publisher's own: keep them exactly as given.
  if (options._meta !== undefined) card['_meta'] = options._meta;
  return card;
}
