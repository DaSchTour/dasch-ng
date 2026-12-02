import type { RobotsRule } from './sitemap';

/**
 * Crawlers that collect content to train AI models. Blocking them keeps your pages out of future training sets.
 * Sources: the operators' crawler pages (OpenAI, Anthropic, Meta, Apple, Google), plus `CCBot`, `Bytespider` and
 * `Amazonbot`, which Cloudflare's managed robots.txt also lists as training crawlers. `Google-Extended` and
 * `Applebot-Extended` are control tokens only: they do not crawl, they limit what Google and Apple do with pages
 * their normal crawlers fetched. Verified December 2026; operators change these lists, so review them from time to time.
 */
export const AI_TRAINING_CRAWLERS: readonly string[] = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'meta-externalagent',
  'CCBot',
  'Bytespider',
  'Amazonbot',
];

/**
 * Crawlers that index pages for AI search products. Blocking them removes your site from those answers and citations.
 * Verified December 2026.
 */
export const AI_SEARCH_CRAWLERS: readonly string[] = ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'meta-webindexer'];

/**
 * Fetchers that load a page because a person asked an AI assistant about it. Several operators say these may ignore
 * `robots.txt` (a person, not a crawler, started the request), so a rule here is a request, not a guarantee.
 * Verified December 2026.
 */
export const AI_USER_CRAWLERS: readonly string[] = ['ChatGPT-User', 'Claude-User', 'Perplexity-User', 'meta-externalfetcher'];

export type AiCrawlerPolicy = 'allow' | 'disallow';

export interface AiCrawlerRulesOptions {
  /** {@link AI_TRAINING_CRAWLERS}. Left out: no rules for them. */
  training?: AiCrawlerPolicy;
  /** {@link AI_SEARCH_CRAWLERS}. Left out: no rules for them. */
  search?: AiCrawlerPolicy;
  /** {@link AI_USER_CRAWLERS}. Left out: no rules for them. */
  user?: AiCrawlerPolicy;
}

/**
 * Creates one `robots.txt` group per crawler that allows or blocks the whole site, for use in
 * `buildRobotsTxt({ rules })`. Group order does not matter.
 *
 * Careful with `allow`: a crawler with its own group ignores the `*` group completely, so a `Disallow: /admin` under `*`
 * no longer applies to it. Add such paths to a rule of your own for that crawler.
 *
 * @example
 * // Be found by AI search and assistants, stay out of training sets.
 * buildRobotsTxt({ rules: [{ userAgent: '*', allow: ['/'] }, ...aiCrawlerRules({ training: 'disallow', search: 'allow', user: 'allow' })] });
 */
export function aiCrawlerRules(options: AiCrawlerRulesOptions): RobotsRule[] {
  const groups: [readonly string[], AiCrawlerPolicy | undefined][] = [
    [AI_TRAINING_CRAWLERS, options.training],
    [AI_SEARCH_CRAWLERS, options.search],
    [AI_USER_CRAWLERS, options.user],
  ];
  return groups.flatMap(([agents, policy]) =>
    policy === undefined ? [] : agents.map((userAgent): RobotsRule => (policy === 'allow' ? { userAgent, allow: ['/'] } : { userAgent, disallow: ['/'] })),
  );
}
