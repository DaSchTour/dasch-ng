import { TestBed } from '@angular/core/testing';
import { REQUEST, type ServerRequest } from '@analogjs/router/tokens';
import { SEO_ORIGIN } from '@dasch-ng/seo/angular';
import { provideSeoOrigin, type SeoOriginOptions } from './origin';

function origin(options: SeoOriginOptions, headers?: Record<string, string>) {
  TestBed.configureTestingModule({
    providers: [provideSeoOrigin(options), ...(headers ? [{ provide: REQUEST, useValue: { headers } as unknown as ServerRequest }] : [])],
  });
  return TestBed.inject(SEO_ORIGIN);
}

describe('provideSeoOrigin', () => {
  it('prefers the configured URL on the server, whatever the Host header says', () => {
    expect(origin({ siteUrl: 'https://example.com/', allowedHosts: ['evil.example'] }, { host: 'evil.example' })).toBe('https://example.com');
  });

  it('derives the origin from an allowed host on the server', () => {
    expect(origin({ allowedHosts: ['example.com'] }, { host: 'example.com', 'x-forwarded-proto': 'https' })).toBe('https://example.com');
  });

  it.each([['evil.example'], ['example.com@evil.example']])('yields null for host %s', (host) => {
    expect(origin({ allowedHosts: ['example.com'] }, { host })).toBeNull();
  });

  it('yields null on the server without any configuration', () => {
    expect(origin({}, { host: 'example.com' })).toBeNull();
  });

  it('uses the configured URL in the browser, else location.origin', () => {
    expect(origin({ siteUrl: 'https://example.com' })).toBe('https://example.com');
    TestBed.resetTestingModule();
    expect(origin({})).toBe(window.location.origin);
  });

  it('rejects an invalid siteUrl at startup', () => {
    expect(() => provideSeoOrigin({ siteUrl: 'example.com' })).toThrow(TypeError);
  });
});
