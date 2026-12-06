import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

// No vi.mock here on purpose: this spec loads the real pdfjs-dist.
// Module namespace objects are not extensible, so any write to
// `import * as PDFJS` throws under real ESM (Vitest, Vite dev server).
describe('PdfViewerComponent with real pdfjs-dist', () => {
  // Spec files can share one module cache. Reset it on both sides so this
  // spec does not get a component bound to another spec's mocks, and vice versa.
  beforeAll(() => vi.resetModules());
  afterAll(() => vi.resetModules());

  it('imports and instantiates without writing to the module namespace', async () => {
    const PDFJS = await import('pdfjs-dist');
    const { PdfViewerComponent } = await import('./pdf-viewer.component');

    expect(Object.isExtensible(PDFJS)).toBe(false);

    const fixture = TestBed.createComponent(PdfViewerComponent);

    expect(fixture.componentInstance).toBeInstanceOf(PdfViewerComponent);
    expect(PDFJS.GlobalWorkerOptions.workerSrc).toContain(`pdfjs-dist@${PDFJS.version}`);
  });
});
