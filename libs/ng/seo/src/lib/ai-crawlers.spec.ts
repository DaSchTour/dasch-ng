import { AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS, AI_USER_CRAWLERS, aiCrawlerRules } from './ai-crawlers';
import { buildRobotsTxt } from './sitemap';

describe('AI crawler lists', () => {
  it('are disjoint and hold no duplicates', () => {
    const all = [...AI_TRAINING_CRAWLERS, ...AI_SEARCH_CRAWLERS, ...AI_USER_CRAWLERS];
    expect(new Set(all.map((a) => a.toLowerCase())).size).toBe(all.length);
  });

  it('keep the purposes apart', () => {
    expect(AI_TRAINING_CRAWLERS).toContain('GPTBot');
    expect(AI_SEARCH_CRAWLERS).toContain('OAI-SearchBot');
    expect(AI_USER_CRAWLERS).toContain('ChatGPT-User');
  });
});

describe('aiCrawlerRules', () => {
  it('returns nothing without a policy', () => {
    expect(aiCrawlerRules({})).toEqual([]);
  });

  it('creates one group per crawler of the chosen purposes', () => {
    const rules = aiCrawlerRules({ training: 'disallow', search: 'allow' });
    expect(rules).toHaveLength(AI_TRAINING_CRAWLERS.length + AI_SEARCH_CRAWLERS.length);
    expect(rules[0]).toEqual({ userAgent: 'GPTBot', disallow: ['/'] });
    expect(rules.at(-1)).toEqual({ userAgent: AI_SEARCH_CRAWLERS.at(-1), allow: ['/'] });
  });

  it('works with buildRobotsTxt', () => {
    expect(buildRobotsTxt({ rules: aiCrawlerRules({ user: 'allow' }).slice(0, 1) })).toBe('User-agent: ChatGPT-User\nAllow: /\n');
  });
});
