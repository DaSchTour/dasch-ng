import { installIntersectionObserverStub, installJsdomStubs, installMatchMediaStub, installResizeObserverStub, installTextEncoderStub } from './jsdom-stubs';

type Target = Record<string, unknown>;
const globals = globalThis as unknown as Target;
const stubbed = ['IntersectionObserver', 'ResizeObserver', 'TextEncoder'];

describe('jsdom stubs', () => {
  const originals = new Map<string, unknown>();

  beforeEach(() => {
    for (const name of [...stubbed, 'matchMedia']) {
      originals.set(name, globals[name]);
      delete globals[name];
    }
  });

  afterEach(() => {
    for (const [name, value] of originals) {
      if (value === undefined) delete globals[name];
      else globals[name] = value;
    }
  });

  it('installs matchMedia that does not match', () => {
    installMatchMediaStub();
    const query = window.matchMedia('(min-width: 1px)');
    expect(query.matches).toBe(false);
    expect(query.media).toBe('(min-width: 1px)');
    const listener = () => undefined;
    query.addListener(listener);
    query.removeListener(listener);
    query.addEventListener('change', listener);
    query.removeEventListener('change', listener);
    expect(query.onchange).toBeNull();
    expect(query.dispatchEvent(new Event('change'))).toBe(false);
  });

  it('encodes an empty call to an empty array', () => {
    installTextEncoderStub();
    expect(new TextEncoder().encode().length).toBe(0);
  });

  it('skips matchMedia when there is no window', () => {
    vi.stubGlobal('window', undefined);
    try {
      expect(() => installMatchMediaStub()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('installs IntersectionObserver and ResizeObserver stubs', () => {
    installIntersectionObserverStub();
    installResizeObserverStub();
    const el = document.createElement('div');
    const intersection = new IntersectionObserver(() => undefined);
    intersection.observe(el);
    intersection.unobserve(el);
    intersection.disconnect();
    const resize = new ResizeObserver(() => undefined);
    resize.observe(el);
    resize.unobserve(el);
    resize.disconnect();
    expect(new IntersectionObserver(() => undefined).takeRecords()).toEqual([]);
  });

  it('encodes UTF-8 like the native TextEncoder', () => {
    const native = new (originals.get('TextEncoder') as typeof TextEncoder)();
    installTextEncoderStub();
    const text = 'aé€😀';
    expect(Array.from(new TextEncoder().encode(text))).toEqual(Array.from(native.encode(text)));
  });

  it('keeps APIs that already exist', () => {
    const existing = class {};
    globals['ResizeObserver'] = existing;
    globals['IntersectionObserver'] = existing;
    globals['TextEncoder'] = existing;
    const matchMedia = () => ({}) as MediaQueryList;
    window.matchMedia = matchMedia;
    installJsdomStubs();
    for (const name of stubbed) expect(globals[name]).toBe(existing);
    expect(window.matchMedia).toBe(matchMedia);
  });

  it('installs everything at once', () => {
    installJsdomStubs();
    for (const name of [...stubbed, 'matchMedia']) {
      expect(globals[name]).toBeDefined();
    }
  });
});
