import { compact, isoDuration } from './json-ld';
import { httpUrl, isoDate, oneLine, requiredLine } from './validate';

/** A schema.org node as a plain object. `@context` is added once by {@link jsonLdGraph}. */
export type SchemaNode = { '@type': string } & Record<string, unknown>;

/** A pointer to another node of the same graph, by its `@id`. */
export interface SchemaRef {
  '@id': string;
}

const url = (value: string, what: string) => httpUrl(value, what);
const text = (value: string, what: string) => requiredLine(value, what);
const optText = (value: string | undefined, what: string) => (value === undefined ? undefined : oneLine(value, what));
const optUrl = (value: string | undefined, what: string) => (value === undefined ? undefined : url(value, what));
const optDate = (value: string | Date | undefined, what: string) => (value === undefined ? undefined : isoDate(value, what));
const id = (value: string | undefined) => (value === undefined ? undefined : url(value, '@id'));
const ref = (value: SchemaRef | undefined) => (value === undefined ? undefined : { '@id': url(value['@id'], '@id') });

/** Wraps nodes in one `@graph` with the `@context`, ready for `serializeJsonLd`. Nodes can point at each other by `@id`. */
export function jsonLdGraph(...nodes: SchemaNode[]): { '@context': 'https://schema.org'; '@graph': SchemaNode[] } {
  return { '@context': 'https://schema.org', '@graph': nodes };
}

export interface OrganizationInput {
  name: string;
  url: string;
  /** `@id` to link this node from others, for example `https://example.com/#organization`. */
  id?: string;
  logo?: string;
  description?: string;
  /** Profile pages of the organization on other sites. */
  sameAs?: string[];
}

/** schema.org `Organization`. Only the fields you pass are written. */
export function organization(input: OrganizationInput): SchemaNode {
  return compact({
    '@type': 'Organization',
    '@id': id(input.id),
    name: text(input.name, 'name'),
    url: url(input.url, 'url'),
    logo: optUrl(input.logo, 'logo'),
    description: optText(input.description, 'description'),
    sameAs: input.sameAs?.map((u) => url(u, 'sameAs')),
  }) as SchemaNode;
}

export interface WebSiteInput {
  name: string;
  url: string;
  id?: string;
  description?: string;
  inLanguage?: string;
  publisher?: SchemaRef;
}

/** schema.org `WebSite`. */
export function webSite(input: WebSiteInput): SchemaNode {
  return compact({
    '@type': 'WebSite',
    '@id': id(input.id),
    name: text(input.name, 'name'),
    url: url(input.url, 'url'),
    description: optText(input.description, 'description'),
    inLanguage: optText(input.inLanguage, 'inLanguage'),
    publisher: ref(input.publisher),
  }) as SchemaNode;
}

export interface WebPageInput {
  url: string;
  name: string;
  id?: string;
  description?: string;
  inLanguage?: string;
  datePublished?: string | Date;
  dateModified?: string | Date;
  /** The `WebSite` this page belongs to. */
  isPartOf?: SchemaRef;
  breadcrumb?: SchemaRef;
  primaryImageOfPage?: string;
}

/** schema.org `WebPage`. */
export function webPage(input: WebPageInput): SchemaNode {
  return compact({
    '@type': 'WebPage',
    '@id': id(input.id),
    url: url(input.url, 'url'),
    name: text(input.name, 'name'),
    description: optText(input.description, 'description'),
    inLanguage: optText(input.inLanguage, 'inLanguage'),
    datePublished: optDate(input.datePublished, 'datePublished'),
    dateModified: optDate(input.dateModified, 'dateModified'),
    isPartOf: ref(input.isPartOf),
    breadcrumb: ref(input.breadcrumb),
    primaryImageOfPage:
      input.primaryImageOfPage === undefined ? undefined : { '@type': 'ImageObject', url: url(input.primaryImageOfPage, 'primaryImageOfPage') },
  }) as SchemaNode;
}

/** schema.org `BreadcrumbList`. Positions start at 1. Pass `id` to reference the list from a `WebPage`. */
export function breadcrumbList(items: readonly { name: string; url: string }[], options: { id?: string } = {}): SchemaNode {
  return compact({
    '@type': 'BreadcrumbList',
    '@id': id(options.id),
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: text(item.name, 'name'), item: url(item.url, 'url') })),
  }) as SchemaNode;
}

/** schema.org `FAQPage`. The answer is plain text or simple HTML, as Google accepts it. */
export function faqPage(questions: readonly { question: string; answer: string }[]): SchemaNode {
  return compact({
    '@type': 'FAQPage',
    mainEntity: questions.map((q) => ({
      '@type': 'Question',
      name: text(q.question, 'question'),
      acceptedAnswer: { '@type': 'Answer', text: text(q.answer, 'answer') },
    })),
  }) as SchemaNode;
}

export interface SchemaAuthor {
  name: string;
  url?: string;
  /** Default `Person`. */
  type?: 'Person' | 'Organization';
}

export interface ArticleInput {
  headline: string;
  url: string;
  /** Default `Article`. */
  type?: 'Article' | 'BlogPosting' | 'NewsArticle';
  id?: string;
  description?: string;
  image?: string | string[];
  datePublished?: string | Date;
  dateModified?: string | Date;
  author?: SchemaAuthor | SchemaAuthor[];
  publisher?: SchemaRef;
  inLanguage?: string;
}

/** schema.org `Article`, `BlogPosting` or `NewsArticle`. */
export function article(input: ArticleInput): SchemaNode {
  const authors =
    input.author === undefined
      ? undefined
      : [input.author].flat().map((a) => compact({ '@type': a.type ?? 'Person', name: text(a.name, 'author name'), url: optUrl(a.url, 'author url') }));
  const images = input.image === undefined ? undefined : [input.image].flat().map((i) => url(i, 'image'));
  return compact({
    '@type': input.type ?? 'Article',
    '@id': id(input.id),
    headline: text(input.headline, 'headline'),
    url: url(input.url, 'url'),
    description: optText(input.description, 'description'),
    image: images && (images.length === 1 ? images[0] : images),
    datePublished: optDate(input.datePublished, 'datePublished'),
    dateModified: optDate(input.dateModified, 'dateModified'),
    author: authors && (authors.length === 1 ? authors[0] : authors),
    publisher: ref(input.publisher),
    inLanguage: optText(input.inLanguage, 'inLanguage'),
  }) as SchemaNode;
}

export interface VideoObjectInput {
  name: string;
  description?: string;
  thumbnailUrl: string | string[];
  uploadDate: string | Date;
  /** Direct media file. Google wants this or `embedUrl`. */
  contentUrl?: string;
  embedUrl?: string;
  /** Length in milliseconds (written as an ISO 8601 duration) or an ISO 8601 duration string. */
  duration?: number | string;
  inLanguage?: string;
}

/** schema.org `VideoObject`. */
export function videoObject(input: VideoObjectInput): SchemaNode {
  const thumbs = [input.thumbnailUrl].flat().map((u) => url(u, 'thumbnailUrl'));
  return compact({
    '@type': 'VideoObject',
    name: text(input.name, 'name'),
    description: optText(input.description, 'description'),
    thumbnailUrl: thumbs.length === 1 ? thumbs[0] : thumbs,
    uploadDate: isoDate(input.uploadDate, 'uploadDate'),
    contentUrl: optUrl(input.contentUrl, 'contentUrl'),
    embedUrl: optUrl(input.embedUrl, 'embedUrl'),
    duration: typeof input.duration === 'number' ? isoDuration(input.duration) : optText(input.duration, 'duration'),
    inLanguage: optText(input.inLanguage, 'inLanguage'),
  }) as SchemaNode;
}

export type OfferAvailability = 'InStock' | 'OutOfStock' | 'PreOrder' | 'BackOrder' | 'SoldOut' | 'LimitedAvailability' | 'OnlineOnly' | 'Discontinued';

export interface OfferInput {
  /** Number or a decimal string. Written as a string with the given digits. */
  price: number | string;
  /** ISO 4217 code such as `EUR`. */
  priceCurrency: string;
  url?: string;
  availability?: OfferAvailability;
  priceValidUntil?: string | Date;
}

const AVAILABILITY = new Set<string>(['InStock', 'OutOfStock', 'PreOrder', 'BackOrder', 'SoldOut', 'LimitedAvailability', 'OnlineOnly', 'Discontinued']);

/** schema.org `Offer`. */
export function offer(input: OfferInput): SchemaNode {
  const price = String(input.price).trim();
  if (!/^\d+(\.\d+)?$/.test(price)) throw new TypeError(`price must be a non-negative number, got ${JSON.stringify(input.price)}`);
  if (!/^[A-Z]{3}$/.test(input.priceCurrency))
    throw new TypeError(`priceCurrency must be an ISO 4217 code such as EUR, got ${JSON.stringify(input.priceCurrency)}`);
  if (input.availability !== undefined && !AVAILABILITY.has(input.availability))
    throw new TypeError(`Unknown availability ${JSON.stringify(input.availability)}`);
  return compact({
    '@type': 'Offer',
    price,
    priceCurrency: input.priceCurrency,
    url: optUrl(input.url, 'url'),
    availability: input.availability && `https://schema.org/${input.availability}`,
    priceValidUntil: optDate(input.priceValidUntil, 'priceValidUntil'),
  }) as SchemaNode;
}
