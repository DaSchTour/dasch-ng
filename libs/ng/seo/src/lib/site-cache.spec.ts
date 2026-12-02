import { siteCacheHeaders } from './site-cache';

describe('siteCacheHeaders', () => {
  it('caches publicly for a configured origin', () => {
    expect(siteCacheHeaders({ configured: true })).toEqual({ 'Cache-Control': 'public, max-age=3600' });
    expect(siteCacheHeaders({ configured: true, maxAge: 60 })).toEqual({ 'Cache-Control': 'public, max-age=60' });
  });

  it('does not share responses for a request derived origin', () => {
    expect(siteCacheHeaders({ configured: false, maxAge: 60 })).toEqual({ 'Cache-Control': 'private, no-cache', Vary: 'Host, X-Forwarded-Proto' });
  });

  it('rejects an invalid max age', () => {
    expect(() => siteCacheHeaders({ configured: true, maxAge: -1 })).toThrow(RangeError);
    expect(() => siteCacheHeaders({ configured: true, maxAge: 1.5 })).toThrow(RangeError);
  });
});
