import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { RESPONSE, type ServerResponse } from '@analogjs/router/tokens';
import { redirectTo, setNotFoundStatus, setUnavailableStatus } from './response';

@Component({ selector: 'lib-target', template: 'target' })
class TargetComponent {}

function fakeResponse() {
  const headers: Record<string, string> = {};
  return { statusCode: 200, headers, setHeader: (name: string, value: string) => void (headers[name] = value) };
}

function server() {
  const response = fakeResponse();
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'target', component: TargetComponent }]), { provide: RESPONSE, useValue: response as unknown as ServerResponse }],
  });
  return response;
}

describe('response helpers on the server', () => {
  it('sets 404', () => {
    const response = server();
    TestBed.runInInjectionContext(setNotFoundStatus);
    expect(response.statusCode).toBe(404);
  });

  it('sets 503 with Retry-After and rejects bad values', () => {
    const response = server();
    TestBed.runInInjectionContext(() => setUnavailableStatus(120));
    expect(response).toMatchObject({ statusCode: 503, headers: { 'Retry-After': '120' } });
    for (const bad of [0, -1, 1.5, NaN]) expect(() => TestBed.runInInjectionContext(() => setUnavailableStatus(bad))).toThrow(RangeError);
  });

  it.each([
    [undefined, 302],
    [301 as const, 301],
    [308 as const, 308],
  ])('redirects with status %s', (status, expected) => {
    const response = server();
    TestBed.runInInjectionContext(() => redirectTo('/de/about?x=1', status));
    expect(response).toMatchObject({ statusCode: expected, headers: { Location: '/de/about?x=1' } });
  });

  it.each(['//evil.example', 'https://evil.example', '/\\evil.example', '/a\r\nSet-Cookie: x=y', 'relative', ''])('refuses to redirect to %j', (target) => {
    const response = server();
    expect(() => TestBed.runInInjectionContext(() => redirectTo(target))).toThrow(TypeError);
    expect(response.statusCode).toBe(200);
  });
});

describe('response helpers in the browser', () => {
  it('status helpers do nothing', () => {
    TestBed.configureTestingModule({});
    expect(() => TestBed.runInInjectionContext(() => (setNotFoundStatus(), setUnavailableStatus(5)))).not.toThrow();
  });

  it('redirect navigates and replaces the history entry', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'target', component: TargetComponent }])] });
    const harness = await RouterTestingHarness.create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    TestBed.runInInjectionContext(() => redirectTo('/target'));
    await harness.fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/target', { replaceUrl: true });
    expect(TestBed.inject(Router).url).toBe('/target');
  });
});
