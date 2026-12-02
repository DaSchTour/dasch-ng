import { serializeJsonLd } from './json-ld';
import { article, breadcrumbList, faqPage, jsonLdGraph, offer, organization, videoObject, webPage, webSite } from './schema-org';

describe('schema.org builders', () => {
  it('organization writes only given fields', () => {
    expect(organization({ name: 'Example', url: 'https://example.com', id: 'https://example.com/#org', sameAs: ['https://social.example/x'] })).toEqual({
      '@type': 'Organization',
      '@id': 'https://example.com/#org',
      name: 'Example',
      url: 'https://example.com/',
      sameAs: ['https://social.example/x'],
    });
    expect(organization({ name: 'E', url: 'https://example.com', sameAs: [] })).not.toHaveProperty('sameAs');
  });

  it('webSite and webPage link by @id and format dates', () => {
    expect(webSite({ name: 'E', url: 'https://example.com', publisher: { '@id': 'https://example.com/#org' } })['publisher']).toEqual({
      '@id': 'https://example.com/#org',
    });
    const page = webPage({
      url: 'https://example.com/a',
      name: 'A',
      datePublished: new Date('2026-01-01T00:00:00Z'),
      isPartOf: { '@id': 'https://example.com/#site' },
      primaryImageOfPage: 'https://example.com/i.png',
    });
    expect(page).toMatchObject({
      '@type': 'WebPage',
      datePublished: '2026-01-01T00:00:00.000Z',
      primaryImageOfPage: { '@type': 'ImageObject', url: 'https://example.com/i.png' },
    });
  });

  it('breadcrumbList numbers items from 1', () => {
    expect(
      breadcrumbList([
        { name: 'Home', url: 'https://example.com' },
        { name: 'A', url: 'https://example.com/a' },
      ])['itemListElement'],
    ).toEqual([
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.com/' },
      { '@type': 'ListItem', position: 2, name: 'A', item: 'https://example.com/a' },
    ]);
  });

  it('faqPage writes Question and Answer nodes', () => {
    expect(faqPage([{ question: 'Why?', answer: 'Because.' }])).toEqual({
      '@type': 'FAQPage',
      mainEntity: [{ '@type': 'Question', name: 'Why?', acceptedAnswer: { '@type': 'Answer', text: 'Because.' } }],
    });
  });

  it('article supports type, one or many authors and images', () => {
    const a = article({ headline: 'H', url: 'https://example.com/a', type: 'BlogPosting', image: 'https://example.com/i.png', author: { name: 'Ann' } });
    expect(a).toMatchObject({ '@type': 'BlogPosting', image: 'https://example.com/i.png', author: { '@type': 'Person', name: 'Ann' } });
    const b = article({ headline: 'H', url: 'https://example.com/a', author: [{ name: 'A' }, { name: 'B', type: 'Organization', url: 'https://b.example' }] });
    expect(b['author']).toHaveLength(2);
    expect(b['@type']).toBe('Article');
  });

  it('videoObject turns milliseconds into an ISO duration', () => {
    expect(
      videoObject({
        name: 'V',
        thumbnailUrl: 'https://example.com/t.jpg',
        uploadDate: '2026-01-01',
        duration: 90_000,
        contentUrl: 'https://example.com/v.mp4',
      }),
    ).toMatchObject({
      '@type': 'VideoObject',
      duration: 'PT1M30S',
      thumbnailUrl: 'https://example.com/t.jpg',
    });
  });

  it('offer maps availability to schema.org URLs and keeps a zero price', () => {
    expect(offer({ price: 0, priceCurrency: 'EUR', availability: 'InStock' })).toEqual({
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'EUR',
      availability: 'https://schema.org/InStock',
    });
    expect(offer({ price: '19.90', priceCurrency: 'EUR' })['price']).toBe('19.90');
  });

  it('jsonLdGraph sets @context and @graph, and serializes safely', () => {
    const graph = jsonLdGraph(organization({ name: '</script><script>alert(1)</script>', url: 'https://example.com' }));
    expect(graph['@context']).toBe('https://schema.org');
    expect(graph['@graph']).toHaveLength(1);
    expect(serializeJsonLd(graph)).not.toContain('</script>');
  });

  it.each([
    ['organization without name', () => organization({ name: ' ', url: 'https://example.com' })],
    ['organization with javascript url', () => organization({ name: 'E', url: 'javascript:alert(1)' })],
    ['sameAs with relative url', () => organization({ name: 'E', url: 'https://example.com', sameAs: ['/x'] })],
    ['control character in name', () => webSite({ name: 'a\u0000', url: 'https://example.com' })],
    ['invalid ref', () => webPage({ url: 'https://example.com', name: 'A', isPartOf: { '@id': 'nope' } })],
    ['invalid date', () => article({ headline: 'H', url: 'https://example.com', datePublished: new Date('x') })],
    ['breadcrumb with bad url', () => breadcrumbList([{ name: 'A', url: 'a' }])],
    ['video without thumbnail url', () => videoObject({ name: 'V', thumbnailUrl: 'x', uploadDate: '2026-01-01' })],
    ['negative price', () => offer({ price: -1, priceCurrency: 'EUR' })],
    ['price injection', () => offer({ price: '1"}', priceCurrency: 'EUR' })],
    ['lowercase currency', () => offer({ price: 1, priceCurrency: 'eur' })],
    ['unknown availability', () => offer({ price: 1, priceCurrency: 'EUR', availability: 'Nope' as 'InStock' })],
  ])('rejects %s', (_label, fn) => {
    expect(fn).toThrow(TypeError);
  });
});
