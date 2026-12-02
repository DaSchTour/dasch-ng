# SEO

SEO and server-side rendering helpers. The main entry point is framework-free; the Angular services come in a second entry point.

## Installation

```bash
npm install @dasch-ng/seo
```

## Features

- **JSON-LD**: `serializeJsonLd` makes data safe for a `<script>` tag, plus `isoDuration` and `compact`
- **Sitemaps**: sitemap, sitemap index and `robots.txt` builders (with `Content-Signal` lines) with `hreflang` alternates and video extension
- **Agent discovery**: `llms.txt`, API catalog, ARD manifest, agent skills index, MCP server card, TDM reservation file, `Link` header and a list of known AI crawlers
- **Meta text and schema.org**: page titles, meta descriptions and small builders for the common schema.org types
- **Request origin**: public origin from `Host` and `X-Forwarded-Proto`, only for hosts you allow
- **Security headers**: Content Security Policy (enforcing or report-only) and companion headers, with header injection checks
- **Angular**: a `JsonLd` service and a head service for canonical URL, `hreflang`, `og:url`, `og:locale` and `noindex`

## Entry points

| Entry point             | Needs Angular | Content                                                 |
| ----------------------- | ------------- | ------------------------------------------------------- |
| `@dasch-ng/seo`         | No            | All helpers below                                       |
| `@dasch-ng/seo/angular` | Yes           | `JsonLd`, `SeoHeadSync`, `provideSeoHead`, `SEO_ORIGIN` |

All Angular packages are optional peer dependencies, so a plain Node server installs the library without Angular.

## JSON-LD

```typescript
import { compact, isoDuration, serializeJsonLd } from '@dasch-ng/seo';

const json = serializeJsonLd(
  compact({
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: title,
    description: undefined, // dropped
    duration: isoDuration(3_723_000), // "PT1H2M3S"
  }),
);
```

`serializeJsonLd` writes `<`, `>`, `&`, U+2028 and U+2029 as `\uXXXX`. The output is still valid JSON, but user supplied text can never contain `</script>`.

`compact` removes `null`, `undefined`, empty strings, empty arrays and empty objects (recursively). `0` and `false` stay.

## Sitemaps and robots.txt

```typescript
import { buildRobotsTxt, buildSitemap, buildSitemapIndex } from '@dasch-ng/seo';

buildSitemap([
  {
    loc: 'https://example.com/en/film',
    lastmod: new Date(),
    alternates: [
      { hreflang: 'en', href: 'https://example.com/en/film' },
      { hreflang: 'de', href: 'https://example.com/de/film' },
      { hreflang: 'x-default', href: 'https://example.com/en/film' },
    ],
    video: [{ title: 'Film', description: 'A film', thumbnailUrl: 'https://example.com/t.jpg', contentUrl: 'https://example.com/f.mp4', duration: 120 }],
  },
]);

buildSitemapIndex([{ loc: 'https://example.com/sitemap-1.xml' }]);
buildRobotsTxt({ rules: [{ userAgent: '*', disallow: ['/admin'] }], sitemaps: ['https://example.com/sitemap.xml'] });
```

All URLs must be absolute `http` or `https`, otherwise the builder throws. Values are XML-escaped. A sitemap holds at most 50,000 URLs, so split larger sets and link them with `buildSitemapIndex`. `buildRobotsTxt` throws on line breaks, which would inject extra directives. `escapeXml` is exported for your own XML.

## Agent discovery

AI assistants and agents look for machine-readable files that say what a site offers and what they may do with it. These builders write those files. Each one is a pure function: it returns a string or a JSON-ready object, and you serve it from your own route.

::: warning Young formats
Most of these formats are drafts or community proposals and still change. The JSDoc of each function links the specification it follows. Check the links before you rely on a field.
:::

**Why**: agents cannot guess what your site offers or what they may do with it, and a wrong file is worse than none. These builders follow the specs and refuse bad input.

**When to use**: when you serve a public site or API and want AI assistants to find it, cite it correctly, or leave it alone. Pick only the files you need, each section below says when.

Origins must look like `https://example.com` (no path, query or credentials). URL inputs must be absolute `http` or `https`, or a path starting with `/` where the function says so. Everything is validated, and bad input throws a `TypeError`, so configuration or user input cannot inject lines, headers or markup.

### llms.txt

[llms.txt](https://llmstxt.org) is a short Markdown map of your site for language models.

**Why**: an assistant can read a few curated links instead of crawling every page. **When to use**: you have docs or content you want assistants to find first. The current spec gives a section called `Optional` no special meaning, use it as a normal name.

```typescript
import { buildLlmsTxt } from '@dasch-ng/seo';

buildLlmsTxt({
  origin: 'https://example.com',
  title: 'Example',
  summary: 'Example sells widgets and documents them well.',
  sections: [
    { title: 'Docs', links: [{ title: 'Getting started', url: '/docs/start.md', description: 'Install and first steps' }] },
    { title: 'Optional', links: [{ title: 'Blog', url: '/blog' }] },
  ],
});
```

Titles and notes are one line: line breaks collapse to a space, so a title cannot add a heading or list item. `[`, `]` and `\` in link titles are escaped.

### API catalog

[RFC 9727](https://www.rfc-editor.org/rfc/rfc9727) defines `/.well-known/api-catalog`, a linkset ([RFC 9264](https://www.rfc-editor.org/rfc/rfc9264)) that lists your APIs with links to their description, documentation and status.

**Why**: tools find your OpenAPI document without asking you. **When to use**: you offer a public API. Use `buildLinkHeader` whenever you want to point at a resource from an HTTP response.

```typescript
import { API_CATALOG_CONTENT_TYPE, buildApiCatalog, buildLinkHeader } from '@dasch-ng/seo';

const catalog = buildApiCatalog({
  origin: 'https://example.com',
  apis: [
    {
      href: '/api/v1',
      serviceDesc: { href: '/api/v1/openapi.json', type: 'application/json' },
      serviceDoc: '/docs/api',
      status: 'https://status.example.com',
    },
  ],
});
// Serve as JSON with Content-Type: API_CATALOG_CONTENT_TYPE

// Advertise it on normal responses, and on HEAD /.well-known/api-catalog
const link = buildLinkHeader([{ href: '/.well-known/api-catalog', rel: 'api-catalog' }]);
```

`buildLinkHeader` ([RFC 8288](https://www.rfc-editor.org/rfc/rfc8288)) quotes and escapes every parameter and rejects line breaks, so values cannot add header lines. A title with non-ASCII characters is sent as `title*`.

### ARD manifest and AI Catalog

Two formats list the MCP servers, agent cards and skills of a domain. [Agentic Resource Discovery](https://github.com/ards-project/ard-spec) (v0.91, a proposal) uses `/.well-known/ard.json` and calls `/.well-known/ai-catalog.json` its predecessor. The [AI Catalog](https://github.com/Agent-Card/ai-catalog) (v0.9, a release candidate) is that predecessor, and MCP clients still look for it. They differ in small ways: a catalog needs `specVersion` and its entries may leave out `displayName`, an ARD manifest has only `entries` and every entry needs `displayName`. `buildArdManifest` and `buildAiCatalog` write one each, and a site can serve both.

**Why**: agents and registries find your MCP server or skills from the domain alone. **When to use**: you run an MCP server or publish skills for others to use.

```typescript
import { ARD_ENTRY_TYPES, buildArdManifest } from '@dasch-ng/seo';

buildArdManifest({
  origin: 'https://example.com',
  entries: [
    {
      identifier: 'urn:air:example.com:mcp/docs',
      displayName: 'Docs search',
      type: ARD_ENTRY_TYPES.mcpServerCard,
      url: '/mcp/server-card',
      representativeQueries: ['find the setup guide', 'how do I reset my password'],
    },
  ],
});
```

An entry needs `identifier`, `type` and exactly one of `url` or `data`, and for ARD also `displayName`. `representativeQueries` (2 to 5 sample questions) is what ARD registries index. `buildAiCatalog` takes the same options and writes `specVersion` (default `0.9`).

### Agent skills index

[Agent Skills Discovery](https://github.com/cloudflare/agent-skills-discovery-rfc) (draft v0.2.0) lists skills at `/.well-known/agent-skills/index.json`. Each skill carries a SHA-256 digest of the exact bytes you serve.

**Why**: clients verify what they download. **When to use**: you publish `SKILL.md` files or skill archives. Hash the final bytes, a changed line ending changes the digest.

```typescript
import { buildAgentSkillsIndex, sha256Digest } from '@dasch-ng/seo';

const index = buildAgentSkillsIndex([
  {
    name: 'code-review',
    description: 'Review code for bugs and style.',
    url: '/.well-known/agent-skills/code-review/SKILL.md',
    digest: await sha256Digest(skillMarkdown), // 'sha256:<hex>', uses Web Crypto
  },
]);
```

### MCP server card

A [server card](https://modelcontextprotocol.io/seps/2127-mcp-server-cards) (an experimental MCP extension) describes how to connect to a remote MCP server. The spec fixes no path: the recommended place is `<your MCP URL>/server-card`, and clients learn it from an AI Catalog or ARD entry. Cards must not hold secrets and list no tools.

**Why**: a client can set itself up from the card. **When to use**: you run a remote MCP server.

```typescript
import { buildMcpServerCard } from '@dasch-ng/seo';

buildMcpServerCard({
  name: 'com.example/docs',
  version: '1.0.0',
  description: 'Search the Example documentation.',
  remotes: [{ type: 'streamable-http', url: 'https://example.com/mcp' }],
});
```

### TDM reservation

The W3C [TDM Reservation Protocol](https://www.w3.org/community/reports/tdmrep/CG-FINAL-tdmrep-20240510/) says in `/.well-known/tdmrep.json` whether you reserve the rights to text and data mining. This is what EU copyright law asks of rights holders who want to opt out.

**Why**: a machine-readable opt-out is easier to prove than a sentence in your terms. **When to use**: you want to reserve (or explicitly allow) mining of your content.

```typescript
import { buildTdmRep } from '@dasch-ng/seo';

buildTdmRep([
  { location: '/press/*', reserved: false },
  { location: '/', reserved: true, policy: 'https://example.com/tdm-policy.json' },
]); // the first matching rule wins
```

### AI crawlers and content signals

Lists of known AI crawlers are split by purpose: `AI_TRAINING_CRAWLERS` (collect data to train models), `AI_SEARCH_CRAWLERS` (index pages for AI search) and `AI_USER_CRAWLERS` (fetch a page because a person asked). `aiCrawlerRules` turns a choice per purpose into `robots.txt` groups, and `contentSignal` adds a `Content-Signal` line ([contentsignals.org](https://contentsignals.org)) to a group.

```typescript
import { aiCrawlerRules, buildRobotsTxt } from '@dasch-ng/seo';

buildRobotsTxt({
  rules: [
    { userAgent: '*', allow: ['/'], contentSignal: { search: true, aiInput: true, aiTrain: false } },
    // Be found by AI search and assistants, stay out of training sets
    ...aiCrawlerRules({ training: 'disallow', search: 'allow', user: 'allow' }),
  ],
  sitemaps: ['https://example.com/sitemap.xml'],
});
```

**Why**: crawlers differ in purpose. You may want to be cited by AI search but stay out of training sets. **When to use**: you decide which AI crawlers may fetch your site.

A crawler with its own `robots.txt` group ignores the `*` group completely, so repeat paths such as `/admin` in a rule of your own for that crawler. `Content-Signal` is Cloudflare's proposal, not a standard, and the `use=` value of its newer docs is not modelled. `robots.txt` is a request, not a lock. Some operators say their user-triggered fetchers may ignore it, and the lists change, so review them from time to time.

### API

| Function or constant                                                      | Purpose                                                 |
| ------------------------------------------------------------------------- | ------------------------------------------------------- |
| `buildLlmsTxt(options)`                                                   | `llms.txt` Markdown                                     |
| `buildApiCatalog(options)`, `API_CATALOG_CONTENT_TYPE`                    | RFC 9727 API catalog and its media type                 |
| `buildLinkHeader(links)`                                                  | HTTP `Link` header value                                |
| `buildArdManifest(options)`, `buildAiCatalog(options)`, `ARD_ENTRY_TYPES` | `/.well-known/ard.json`, `/.well-known/ai-catalog.json` |
| `buildAgentSkillsIndex(skills)`, `sha256Digest(content)`                  | Agent skills index and content digest                   |
| `buildMcpServerCard(options)`, `MCP_SERVER_CARD_CONTENT_TYPE`             | MCP server card                                         |
| `buildTdmRep(rules)`                                                      | `/.well-known/tdmrep.json`                              |
| `AI_TRAINING_CRAWLERS`, `AI_SEARCH_CRAWLERS`, `AI_USER_CRAWLERS`          | Known AI crawler tokens by purpose                      |
| `aiCrawlerRules(options)`                                                 | `robots.txt` groups that allow or block those crawlers  |

## Meta text and schema.org

### Titles and descriptions

**Why**: search results cut long titles and descriptions at a fixed length, and a cut in the middle of a word or an emoji looks broken. **When to use**: you build `<title>` and meta description from CMS text.

```typescript
import { pageTitle, toMetaDescription } from '@dasch-ng/seo';

pageTitle('Pricing', 'Example'); // 'Pricing | Example'
pageTitle('A very long page title that fills the line', 'Example'); // the title alone when the result is over 60 characters

toMetaDescription(article.text); // max 160 characters, cut at a word, ends with "…", or null for empty text
```

`pageTitle(title, brand, { separator, max })` appends the brand only while the result fits `max` (default 60). `toMetaDescription(text, max = 160)` collapses whitespace and counts characters as code points. It cuts with `Intl.Segmenter`, so emoji, combined characters and text without spaces are never split in the middle. It returns `null` for empty text so you can leave the tag out.

### schema.org builders

**Why**: hand-written JSON-LD easily ends up with empty fields, wrong dates or unchecked URLs. **When to use**: you add structured data to pages. Skip it if you only need a single static snippet.

Small typed functions that return plain objects and write only the fields you pass. They have no `@context`: `jsonLdGraph` adds it once. Nodes link to each other with `@id`.

```typescript
import { article, breadcrumbList, jsonLdGraph, organization, serializeJsonLd, webPage, webSite } from '@dasch-ng/seo';

const org = { '@id': 'https://example.com/#organization' };
const site = { '@id': 'https://example.com/#website' };

const json = serializeJsonLd(
  jsonLdGraph(
    organization({ id: org['@id'], name: 'Example', url: 'https://example.com', logo: 'https://example.com/logo.png' }),
    webSite({ id: site['@id'], name: 'Example', url: 'https://example.com', publisher: org }),
    webPage({ url: 'https://example.com/blog/post', name: 'Post', isPartOf: site }),
    breadcrumbList([
      { name: 'Home', url: 'https://example.com' },
      { name: 'Blog', url: 'https://example.com/blog' },
    ]),
    article({
      headline: 'Post',
      url: 'https://example.com/blog/post',
      type: 'BlogPosting',
      datePublished: new Date(),
      author: { name: 'Ann' },
      publisher: org,
    }),
  ),
);
```

| Function                         | Writes                                                            |
| -------------------------------- | ----------------------------------------------------------------- |
| `organization(input)`            | `Organization`: name, url, logo, description, `sameAs`            |
| `webSite(input)`                 | `WebSite` with optional `publisher`                               |
| `webPage(input)`                 | `WebPage` with `isPartOf`, `breadcrumb`, dates, main image        |
| `breadcrumbList(items)`          | `BreadcrumbList` with positions from 1                            |
| `faqPage(questions)`             | `FAQPage` with `Question` and `Answer`                            |
| `article(input)`                 | `Article`, `BlogPosting` or `NewsArticle` with authors and images |
| `videoObject(input)`             | `VideoObject`, duration from milliseconds                         |
| `offer(input)`                   | `Offer` with price, currency and availability                     |
| `jsonLdGraph(...nodes)`          | `@context` and `@graph`                                           |
| `pageTitle`, `toMetaDescription` | Text for `<title>` and `<meta name="description">`                |

URL fields must be absolute `http` or `https`, dates may be `Date` objects, and all text is checked for control characters. Bad input throws a `TypeError`.

## Request origin

```typescript
import { requestOrigin } from '@dasch-ng/seo';

requestOrigin(req.headers, { allowedHosts: ['example.com', 'www.example.com'] });
// 'https://example.com', or null
```

The `Host` header is controlled by the client. A wrong origin in canonical links or sitemaps enables cache poisoning, so the function returns `null` unless the host is on the allow list. It also returns `null` for a missing or repeated `Host`, hosts with unusual characters, and protocols other than `http` and `https`. Allow list entries are exact matches, not patterns. The protocol defaults to `https`. Only trust `X-Forwarded-Proto` behind a proxy that sets it.

## Security headers

```typescript
import { buildContentSecurityPolicy, buildSecurityHeaders } from '@dasch-ng/seo';

buildSecurityHeaders({
  extraSources: { 'img-src': ['https://cdn.example.com'], 'script-src': ["'self'", "'nonce-abc123'"] },
  reportUri: '/csp-report',
  reportOnly: true,
});
// { 'Content-Security-Policy-Report-Only': "...", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': ..., 'Strict-Transport-Security': ... }
```

The defaults are restrictive (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`). Add what your app loads through `extraSources`. Sources and directive names that contain `;`, `,`, whitespace or control characters (including line breaks) are rejected with an error, so configuration or user input cannot add directives or headers.

## Accept header

`prefersMarkdown(accept)` is `true` when `text/markdown` is asked for explicitly with a higher quality than `text/html`. Wildcards never select Markdown.

## Angular

### JsonLd

```typescript
import { JsonLd } from '@dasch-ng/seo/angular';

const jsonLd = inject(JsonLd);
jsonLd.set('breadcrumbs', { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [] });
jsonLd.remove('breadcrumbs'); // or jsonLd.set('breadcrumbs', null)
```

One script per id, replaced on repeated calls. It only uses the injected `DOCUMENT`, so it works on the server and keeps the server-rendered tag after hydration.

### Head sync

```typescript
import { provideSeoHead, SEO_ORIGIN } from '@dasch-ng/seo/angular';

providers: [provideRouter(routes), { provide: SEO_ORIGIN, useValue: 'https://example.com' }, provideSeoHead()];
```

Per route, set `data.seo`:

```typescript
{
  path: 'products/:id',
  component: ProductPage,
  data: {
    seo: {
      alternates: { en: '/en/products', de: '/de/produkte' },
      xDefault: 'en', // also written as hreflang="x-default"
      locale: 'en_GB', // og:locale
      // canonical: '/en/products', // default is the current path without query and fragment
      // noindex: true,
    },
  },
}
```

After every navigation the head gets `link rel="canonical"`, `og:url`, `og:locale`, `hreflang` alternates and, with `noindex`, `<meta name="robots" content="noindex">`. Tags are replaced, never duplicated. Only tags the library wrote (marked with `data-seo-head`) are removed again, so a `robots` or `og:locale` tag you set yourself stays. An existing `canonical` or `og:url` tag is taken over and updated. Only `http` and `https` URLs are written.

`SEO_ORIGIN` defaults to `null`. While it is `null`, the URL based tags are left untouched (so a client without an origin does not erase server-rendered ones); `noindex` and `og:locale` still work. In an SSR app derive it from the request with the allow list:

```typescript
{
  provide: SEO_ORIGIN,
  useFactory: () => requestOrigin(inject(REQUEST)?.headers ?? {}, { allowedHosts: ['example.com'] }),
}
```

## Not included

- `htmlToMarkdown`: a correct converter is not small and the library takes no dependencies.

## API Reference

- [API reference](/api/@dasch-ng/seo/README)
- [Source code](https://github.com/DaSchTour/dasch-ng/tree/main/libs/ng/seo)

## License

MIT
