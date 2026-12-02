# @dasch-ng/seo

SEO and server-side rendering helpers: JSON-LD, sitemaps, `robots.txt`, agent discovery files (`llms.txt`, API catalog, ARD manifest, AI catalog, agent skills, MCP server card, TDM reservation), request origin with host validation, security headers, and Angular services that keep the document head in line with the active route.

## Installation

```bash
npm install @dasch-ng/seo
```

The main entry point `@dasch-ng/seo` has no Angular imports and works in plain Node, edge workers and any framework. The Angular services live in `@dasch-ng/seo/angular` (needs `@angular/core`, `@angular/common`, `@angular/router`).

## Framework-free usage

```typescript
import { buildSecurityHeaders, buildSitemap, requestOrigin, serializeJsonLd } from '@dasch-ng/seo';

// Safe to put inside <script type="application/ld+json">
const json = serializeJsonLd({ '@type': 'Product', name: '</script>' });

// Origin only for hosts you allow, otherwise null
const origin = requestOrigin(req.headers, { allowedHosts: ['example.com'] });

const xml = buildSitemap([{ loc: 'https://example.com/', alternates: [{ hreflang: 'de', href: 'https://example.com/de' }] }]);

const headers = buildSecurityHeaders({ extraSources: { 'img-src': ['https://cdn.example.com'] }, reportOnly: true });
```

## Agent discovery

Builders for the files AI agents look for. All of them are pure functions that validate their input. Most formats are drafts, see the JSDoc links.

```typescript
import { aiCrawlerRules, buildApiCatalog, buildLlmsTxt, buildRobotsTxt, buildTdmRep } from '@dasch-ng/seo';

const llms = buildLlmsTxt({
  origin: 'https://example.com',
  title: 'Example',
  summary: 'Widgets.',
  sections: [{ title: 'Docs', links: [{ title: 'Start', url: '/docs/start.md' }] }],
});
const catalog = buildApiCatalog({ origin: 'https://example.com', apis: [{ href: '/api/v1', serviceDesc: '/api/v1/openapi.json' }] });
const tdm = buildTdmRep([{ location: '/', reserved: true }]);
const robots = buildRobotsTxt({ rules: [{ userAgent: '*', allow: ['/'] }, ...aiCrawlerRules({ training: 'disallow', search: 'allow' })] });
```

Also: `buildLinkHeader`, `buildArdManifest`, `buildAiCatalog`, `buildAgentSkillsIndex` with `sha256Digest`, `buildMcpServerCard`. See the documentation for all of them.

## Meta text and schema.org

```typescript
import { jsonLdGraph, organization, pageTitle, serializeJsonLd, toMetaDescription, webSite } from '@dasch-ng/seo';

pageTitle('Pricing', 'Example'); // 'Pricing | Example' (title alone if over 60 characters)
toMetaDescription(text); // up to 160 characters, cut at a word, or null for empty text

const json = serializeJsonLd(
  jsonLdGraph(organization({ name: 'Example', url: 'https://example.com' }), webSite({ name: 'Example', url: 'https://example.com' })),
);
```

Also: `webPage`, `breadcrumbList`, `faqPage`, `article`, `videoObject`, `offer`.

## Angular usage

```typescript
import { JsonLd, provideSeoHead, SEO_ORIGIN } from '@dasch-ng/seo/angular';

bootstrapApplication(App, {
  providers: [provideRouter(routes), { provide: SEO_ORIGIN, useValue: 'https://example.com' }, provideSeoHead()],
});

// routes: { path: 'about', component: About, data: { seo: { noindex: false, alternates: { en: '/en/about', de: '/de/about' }, xDefault: 'en' } } }
inject(JsonLd).set('organization', { '@context': 'https://schema.org', '@type': 'Organization', name: 'Acme' });
```

Not-found pages get `noindex, follow` and no canonical, `hreflang` or `og:url`. Wildcard routes (`path: '**'`, also the AnalogJS catch-all page) are detected automatically, other routes opt in with `data: { seo: { notFound: true } }`. Plain `noindex` keeps the canonical.

## Nitro, h3 and AnalogJS

```typescript
// src/server/routes/sitemap.xml.ts
import { sitemapHandler } from '@dasch-ng/seo/h3';
export default sitemapHandler({ siteUrl: 'https://example.com' }, ({ origin }) => [{ loc: `${origin}/` }]);

// src/server/plugins/markdown.ts: Markdown for `Accept: text/markdown`, with a converter of your choice
import { defineNitroPlugin } from 'nitropack/runtime';
import { markdownNegotiation } from '@dasch-ng/seo/h3';
export default defineNitroPlugin(markdownNegotiation({ convert: (html) => turndown.turndown(html), origin: 'https://example.com' }));

// src/app/pages/about.page.ts
import { pageMeta } from '@dasch-ng/seo/analog';
export const routeMeta = { title: 'About', meta: pageMeta({ title: 'About', description: 'About us' }) };
```

`@dasch-ng/seo/h3` needs `h3` v1, `@dasch-ng/seo/analog` needs `@analogjs/router`. Both are optional peers. Also included: `decideLocaleRedirect` for locale redirects and `htmlToMarkdownDocument`. See the guide for handlers, middleware and a full AnalogJS example.

## Documentation

Full guide and API reference: [dasch.ng/libraries/seo](https://dasch.ng/libraries/seo)

## License

MIT
