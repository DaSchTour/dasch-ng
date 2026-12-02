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
- **Markdown for agents**: `htmlToMarkdownDocument` with the converter of your choice, and the Nitro plugin that serves it
- **Locale redirects**: `decideLocaleRedirect`, a pure function for `Accept-Language` based redirects
- **Nitro and h3**: ready-made handlers and middleware for AnalogJS and other Nitro servers
- **AnalogJS**: response status helpers, `pageMeta` and an origin provider
- **Angular**: a `JsonLd` service and a head service for canonical URL, `hreflang`, `og:url`, `og:locale` and `noindex`

## Entry points

| Entry point             | Needs Angular | Content                                                 |
| ----------------------- | ------------- | ------------------------------------------------------- |
| `@dasch-ng/seo`         | No            | All helpers below                                       |
| `@dasch-ng/seo/angular` | Yes           | `JsonLd`, `SeoHeadSync`, `provideSeoHead`, `SEO_ORIGIN` |
| `@dasch-ng/seo/h3`      | No (`h3` v1)  | Handlers, middleware and a Nitro plugin                 |
| `@dasch-ng/seo/analog`  | Yes           | Helpers that need `@analogjs/router`                    |

All Angular packages, `h3` and `@analogjs/router` are optional peer dependencies, so a plain Node server installs the library without Angular. The main entry point never imports Angular, `h3` or AnalogJS, and `@dasch-ng/seo/h3` never imports Angular.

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

The defaults are restrictive (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'`). Add what your app loads through `extraSources`. Inline scripts are blocked unless they carry a nonce, and Angular SSR writes inline scripts (event replay, state), so give them a nonce with `CSP_NONCE` and `'nonce-...'` in `script-src`. Sources and directive names that contain `;`, `,`, whitespace or control characters (including line breaks) are rejected with an error, so configuration or user input cannot add directives or headers.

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

A not-found page gets `<meta name="robots" content="noindex, follow">` and no `canonical`, `hreflang` alternates or `og:url`. Wildcard routes (`path: '**'`) are detected automatically, any other route can opt in with `data: { seo: { notFound: true } }`. Plain `noindex: true` keeps the canonical, only the wildcard or `notFound` route removes it.

`SEO_ORIGIN` defaults to `null`. While it is `null`, the URL based tags are left untouched (so a client without an origin does not erase server-rendered ones); `noindex` and `og:locale` still work. In an SSR app derive it from the request with the allow list:

```typescript
{
  provide: SEO_ORIGIN,
  useFactory: () => requestOrigin(inject(REQUEST)?.headers ?? {}, { allowedHosts: ['example.com'] }),
}
```

## Markdown for agents

AI agents can ask for a page as Markdown with `Accept: text/markdown`. `htmlToMarkdownDocument` builds the document: YAML front matter with `title`, `description` and `canonical` from the `<head>`, then the Markdown of `<main>` (or `<body>`). You pass the converter, so the library has no HTML parser dependency.

```typescript
import TurndownService from 'turndown';
import { htmlToMarkdownDocument } from '@dasch-ng/seo';

const turndown = new TurndownService();
const markdown = htmlToMarkdownDocument(html, { convert: (h) => turndown.turndown(h), origin: 'https://example.com' });
```

- Scripts, styles, templates and comments are removed before the content is chosen.
- Front matter values are quoted, so titles with `:` or `---` cannot break the header. A `canonical` that is not http(s) is left out.
- With `origin`, root-relative links and images (`/guide`) become absolute.
- `isHtmlDocument(body, contentType)`, `estimateTokens(text)` and `MARKDOWN_CONTENT_TYPE` are small helpers around it.

To serve it from a Nitro server, see `markdownNegotiation` below.

## Locale redirects

`decideLocaleRedirect(pathname, search, acceptLanguage, { locales, defaultLocale })` returns `{ status, location }` or `null`. It does not depend on a framework.

| Request                                 | Result                                                             |
| --------------------------------------- | ------------------------------------------------------------------ |
| `/about`                                | `302` to the best `Accept-Language` match (q values), else default |
| `/DE/about`                             | `301` to `/de/about`                                               |
| `/de/about`                             | `null`                                                             |
| `/api/…`, `/logo.svg`, `/.well-known/…` | `null`, they are not pages (see `isPagePath`)                      |

`location` always starts with a configured locale and a single `/`, so it cannot lead to another host, and the result of a redirect needs no further redirect. The `302` depends on the visitor, so answer it with `Vary: Accept-Language` and no shared caching (the h3 middleware does).

`siteCacheHeaders({ configured })` gives the matching cache headers for documents that contain the site origin: `public, max-age=3600` for a configured origin, otherwise `private, no-cache` with `Vary: Host, X-Forwarded-Proto`, so a forged `Host` header cannot poison a cache.

## Nitro and h3

`@dasch-ng/seo/h3` has handlers and middleware for Nitro (and any h3 v1 app). It needs `h3` `^1.13` and no Angular. All examples are files of an AnalogJS app.

### Origin

Every document handler needs the public origin of the site:

```typescript
const origin = { siteUrl: 'https://example.com' }; // recommended
// or: { allowedHosts: ['example.com', 'www.example.com'] } (derived from the request)
```

A configured `siteUrl` always wins. Without it the origin comes from `Host` and `X-Forwarded-Proto`, but only for allowed hosts (see [Request origin](#request-origin)). `resolveSiteOrigin(event, options)` returns `{ origin, configured }` or `null`.

### Document handlers

`defineSeoHandler({ contentType, origin, build, cors?, cacheSeconds? })` is the base: it sets the content type, sends `siteCacheHeaders` and serializes objects as JSON. When no trusted origin exists it answers `500` with a fixed text and no details. The named handlers add the right content type for you:

```typescript
// src/server/routes/robots.txt.ts
import { robotsTxtHandler } from '@dasch-ng/seo/h3';
export default robotsTxtHandler({ origin: { siteUrl: 'https://example.com' }, sitemapPaths: ['/sitemap.xml'] });

// src/server/routes/sitemap.xml.ts
import { sitemapHandler } from '@dasch-ng/seo/h3';
export default sitemapHandler({ siteUrl: 'https://example.com' }, ({ origin }) => [{ loc: `${origin}/` }, { loc: `${origin}/about` }]);

// src/server/routes/llms.txt.ts
import { llmsTxtHandler } from '@dasch-ng/seo/h3';
export default llmsTxtHandler({ siteUrl: 'https://example.com' }, { title: 'Example', summary: 'Example sells widgets.' });
```

| Handler                                                                             | Serves                                            |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- |
| `robotsTxtHandler`, `sitemapHandler`, `llmsTxtHandler`                              | `robots.txt`, `sitemap.xml`, `llms.txt`           |
| `apiCatalogHandler`, `aiCatalogHandler`, `agentSkillsIndexHandler`, `tdmRepHandler` | the matching `/.well-known/` files, with CORS `*` |

Their data can be a value or a function (also async) that runs per request.

### Middleware

```typescript
// src/server/middleware/headers.ts
import { linkHeaderMiddleware } from '@dasch-ng/seo/h3';
export default linkHeaderMiddleware([{ href: '/.well-known/api-catalog', rel: 'api-catalog' }]);

// src/server/middleware/security.ts
import { securityHeadersMiddleware } from '@dasch-ng/seo/h3';
export default securityHeadersMiddleware({ extraSources: { 'img-src': ['https://cdn.example.com'] } });

// src/server/middleware/locale.ts
import { localeRedirectMiddleware } from '@dasch-ng/seo/h3';
export default localeRedirectMiddleware({ locales: ['en', 'de'], defaultLocale: 'en' });

// src/server/middleware/host.ts
import { hostRedirectMiddleware } from '@dasch-ng/seo/h3';
export default hostRedirectMiddleware({ from: 'www.example.com', to: 'https://example.com' });
```

- `linkHeaderMiddleware` only touches page paths (see `isPagePath`); pass `{ isPage }` to change that.
- `securityHeadersMiddleware` sends `Strict-Transport-Security` only over https.
- `hostRedirectMiddleware` answers `301`, keeps path and query, and takes the target from configuration only.
- Fixed options are validated when the middleware is created, so a bad value stops the server at startup.

Middleware files run in alphabetical order before routes. Name them so that the host redirect comes first (`00-host.ts`).

### Real 404 responses

A single page app answers every unknown path with `200` and the app shell. `notFoundHandler` answers a real `404` for unknown `/.well-known/**` and `*.md` paths (the path is decoded and normalized first, so `../` and `%2e%2e` do not get around it). Other paths pass through. The `markdown` variant is middleware and runs before every route, so do not use it if your app serves `.md` files itself.

```typescript
// src/server/routes/.well-known/[...path].ts  (files with a specific name still win)
import { notFoundHandler } from '@dasch-ng/seo/h3';
export default notFoundHandler({ paths: ['well-known'] });

// src/server/middleware/markdown-404.ts
import { notFoundHandler } from '@dasch-ng/seo/h3';
export default notFoundHandler({ paths: ['markdown'] });
```

### Markdown negotiation

```typescript
// src/server/plugins/markdown.ts
import { defineNitroPlugin } from 'nitropack/runtime';
import TurndownService from 'turndown';
import { markdownNegotiation } from '@dasch-ng/seo/h3';

const turndown = new TurndownService();
export default defineNitroPlugin(markdownNegotiation({ convert: (html) => turndown.turndown(html), origin: 'https://example.com' }));
```

In the `beforeResponse` hook, an HTML page is converted when the request prefers `text/markdown` (see `prefersMarkdown`). The status code stays, `Content-Type` becomes Markdown and `x-markdown-tokens` is an estimate of the size. HTML responses always get `Vary: Accept`. Only `GET` and `HEAD` with a string body are converted, and if the converter throws, the HTML is sent. The `origin` is configuration: the `Host` header is never used. Streamed responses, pages above 5 MB and files that Nitro serves directly (prerendered pages, public assets) are not converted. Without a `Content-Type` on the response, the body must start with `<!doctype html` or `<html`.

## AnalogJS

`@dasch-ng/seo/analog` needs `@analogjs/router`.

```typescript
// src/app/pages/about.page.ts
import { Component } from '@angular/core';
import type { RouteMeta } from '@analogjs/router';
import { pageMeta } from '@dasch-ng/seo/analog';

export const routeMeta: RouteMeta = {
  title: 'About us',
  meta: pageMeta({ title: 'About us', description: () => $localize`We build things.`, image: 'https://example.com/og.png' }),
};

@Component({ template: '<h1>About us</h1>' })
export default class AboutPage {}
```

```typescript
// src/app/app.config.ts
providers: [provideFileRouter(), provideSeoOrigin({ siteUrl: 'https://example.com' }), provideSeoHead()];
```

- `pageMeta({ title, description, image?, type? })` returns the `routeMeta.meta` resolver with `description`, `og:title`, `og:description`, `og:type`, `og:image` and `twitter:card`. Texts may be functions, so `$localize` runs per request.
- `setNotFoundStatus()` and `setUnavailableStatus(retryAfterSeconds)` set `404` or `503` with `Retry-After` on the server response. In the browser they do nothing. Call them in an injection context.
- `redirectTo('/de/about', 302)` sets status and `Location` on the server and navigates with `replaceUrl` in the browser. Only paths are accepted, never other hosts.
- `provideSeoOrigin({ siteUrl?, allowedHosts? })` fills `SEO_ORIGIN`: a configured URL wins, otherwise the server derives it from the request (allowed hosts only) and the browser uses `location.origin`.

The catch-all page (`[...not-found].page.ts`) is a wildcard route, so `provideSeoHead()` gives it `noindex, follow` and no canonical automatically. Call `setNotFoundStatus()` in that page to send the `404` status code.

### Filter states

`provideSeoHead({ noindexFilteredPages: { allowedParams: ['lang'] } })` writes `noindex, follow` for URLs with other query parameters or `page` above 1, so crawlers do not index every search and filter combination. It is off by default. A `noindex` from route data wins.

## Not included

- An HTML to Markdown converter: a correct one is not small and the library takes no dependencies. You pass your own to `htmlToMarkdownDocument` and `markdownNegotiation`.
- Localized route templates, a `UrlSerializer` for locale prefixes, MCP servers and OpenAPI generation.

## API Reference

- [API reference](/api/@dasch-ng/seo/README)
- [API reference: `@dasch-ng/seo/h3`](/api/@dasch-ng/seo/h3/src/README)
- [API reference: `@dasch-ng/seo/analog`](/api/@dasch-ng/seo/analog/src/README)
- [Source code](https://github.com/DaSchTour/dasch-ng/tree/main/libs/ng/seo)

## License

MIT
