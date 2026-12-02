import {
  AI_CATALOG_CONTENT_TYPE,
  API_CATALOG_CONTENT_TYPE,
  type AgentSkillEntry,
  type AiCatalogEntry,
  type ApiCatalogApi,
  type LlmsTxtOptions,
  type RobotsRule,
  type SitemapEntry,
  type TdmRepRule,
  buildAgentSkillsIndex,
  buildAiCatalog,
  buildApiCatalog,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemap,
  buildTdmRep,
} from '@dasch-ng/seo';
import type { EventHandler } from 'h3';
import { type SeoHandlerContext, defineSeoHandler } from './handler';
import type { SiteOriginOptions } from './origin';

/** A value, or a function that creates it per request (may be async). */
export type Source<T> = T | ((context: SeoHandlerContext) => T | Promise<T>);

async function resolve<T>(source: Source<T>, context: SeoHandlerContext): Promise<T> {
  return typeof source === 'function' ? (source as (c: SeoHandlerContext) => T | Promise<T>)(context) : source;
}

const TEXT = 'text/plain; charset=utf-8';

export interface RobotsTxtHandlerOptions {
  origin: SiteOriginOptions;
  /** Defaults to allowing everything, see `buildRobotsTxt`. */
  rules?: RobotsRule[];
  /** Paths of sitemaps on this site, for example `['/sitemap.xml']`. They become absolute with the site origin. */
  sitemapPaths?: readonly string[];
  cacheSeconds?: number;
}

/** Handler for `/robots.txt`. Sitemap paths are turned into absolute URLs with the site origin. */
export function robotsTxtHandler(options: RobotsTxtHandlerOptions): EventHandler {
  for (const path of options.sitemapPaths ?? []) {
    if (!/^\/(?![/\\])/.test(path)) throw new TypeError(`sitemap path must start with a single "/", got ${JSON.stringify(path)}`);
  }
  return defineSeoHandler({
    contentType: TEXT,
    origin: options.origin,
    cacheSeconds: options.cacheSeconds,
    build: ({ origin }) => buildRobotsTxt({ rules: options.rules, sitemaps: options.sitemapPaths?.map((p) => origin + p) }),
  });
}

/** Handler for `/sitemap.xml`. Entries may be a function, for example to read them from a database. */
export function sitemapHandler(origin: SiteOriginOptions, entries: Source<readonly SitemapEntry[]>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({ contentType: 'application/xml; charset=utf-8', origin, cacheSeconds, build: async (c) => buildSitemap(await resolve(entries, c)) });
}

/** Handler for `/llms.txt`. The origin is added for you. */
export function llmsTxtHandler(origin: SiteOriginOptions, options: Source<Omit<LlmsTxtOptions, 'origin'>>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({ contentType: TEXT, origin, cacheSeconds, build: async (c) => buildLlmsTxt({ ...(await resolve(options, c)), origin: c.origin }) });
}

/** Handler for `/.well-known/api-catalog` (RFC 9727), sent as a linkset with CORS enabled. */
export function apiCatalogHandler(origin: SiteOriginOptions, apis: Source<readonly ApiCatalogApi[]>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({
    contentType: API_CATALOG_CONTENT_TYPE,
    origin,
    cacheSeconds,
    cors: true,
    build: async (c) => buildApiCatalog({ origin: c.origin, apis: await resolve(apis, c) }),
  });
}

/** Handler for `/.well-known/ai-catalog.json`, with CORS enabled. */
export function aiCatalogHandler(origin: SiteOriginOptions, entries: Source<readonly AiCatalogEntry[]>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({
    contentType: AI_CATALOG_CONTENT_TYPE,
    origin,
    cacheSeconds,
    cors: true,
    build: async (c) => buildAiCatalog({ origin: c.origin, entries: await resolve(entries, c) }),
  });
}

/** Handler for `/.well-known/agent-skills/index.json`, with CORS enabled. Skills may be async (digests are). */
export function agentSkillsIndexHandler(origin: SiteOriginOptions, skills: Source<readonly AgentSkillEntry[]>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({
    contentType: 'application/json; charset=utf-8',
    origin,
    cacheSeconds,
    cors: true,
    build: async (c) => buildAgentSkillsIndex(await resolve(skills, c)),
  });
}

/** Handler for `/.well-known/tdmrep.json`, with CORS enabled. */
export function tdmRepHandler(origin: SiteOriginOptions, rules: Source<readonly TdmRepRule[]>, cacheSeconds?: number): EventHandler {
  return defineSeoHandler({
    contentType: 'application/json; charset=utf-8',
    origin,
    cacheSeconds,
    cors: true,
    build: async (c) => buildTdmRep(await resolve(rules, c)),
  });
}
