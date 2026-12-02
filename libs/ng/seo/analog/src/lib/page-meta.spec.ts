import { TestBed } from '@angular/core/testing';
import { pageMeta } from './page-meta';

const run = (options: Parameters<typeof pageMeta>[0]) =>
  TestBed.runInInjectionContext(() => pageMeta(options)({} as never, {} as never)) as ReturnType<ReturnType<typeof pageMeta>> & unknown[];

describe('pageMeta', () => {
  it('creates the tags', () => {
    expect(run({ title: 'T', description: 'D' })).toEqual([
      { name: 'description', content: 'D' },
      { property: 'og:title', content: 'T' },
      { property: 'og:description', content: 'D' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ]);
  });

  it('adds the image and a large card, and takes a type', () => {
    const tags = run({ title: 'T', description: 'D', image: 'https://example.com/a.png', type: 'article' });
    expect(tags).toContainEqual({ property: 'og:image', content: 'https://example.com/a.png' });
    expect(tags).toContainEqual({ name: 'twitter:card', content: 'summary_large_image' });
    expect(tags).toContainEqual({ property: 'og:type', content: 'article' });
  });

  it('runs function texts on every call', () => {
    let language = 'en';
    const resolve = pageMeta({ title: () => `title ${language}`, description: () => `desc ${language}` });
    const first = TestBed.runInInjectionContext(() => resolve({} as never, {} as never)) as unknown[];
    language = 'de';
    const second = TestBed.runInInjectionContext(() => resolve({} as never, {} as never)) as unknown[];
    expect(first).toContainEqual({ property: 'og:title', content: 'title en' });
    expect(second).toContainEqual({ property: 'og:title', content: 'title de' });
  });

  it('shortens the description tag but not og:description', () => {
    const long = 'word '.repeat(80).trim();
    const tags = run({ title: 'T', description: long }) as { name?: string; property?: string; content: string }[];
    expect(tags.find((t) => t.name === 'description')?.content.length).toBeLessThanOrEqual(160);
    expect(tags.find((t) => t.property === 'og:description')?.content).toBe(long);
  });

  it('leaves out the description for an empty text', () => {
    expect((run({ title: 'T', description: '  ' }) as { name?: string }[]).some((t) => t.name === 'description')).toBe(false);
  });
});
