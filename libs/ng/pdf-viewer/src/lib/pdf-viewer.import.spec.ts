import { TestBed } from '@angular/core/testing';
import * as PDFJS from 'pdfjs-dist';

// No vi.mock here on purpose: this spec loads the real pdfjs-dist.
// Module namespace objects are not extensible, so any write to
// `import * as PDFJS` throws under real ESM (Vitest, Vite dev server).
describe('PdfViewerComponent with real pdfjs-dist', () => {
  it('sees pdfjs-dist as a real, non-extensible module namespace', () => {
    expect(Object.isExtensible(PDFJS)).toBe(false);
  });

  it('imports and instantiates without writing to the module namespace', async () => {
    const { PdfViewerComponent } = await import('./pdf-viewer.component');

    const fixture = TestBed.createComponent(PdfViewerComponent);

    expect(fixture.componentInstance).toBeInstanceOf(PdfViewerComponent);
    expect(PDFJS.GlobalWorkerOptions.workerSrc).toContain(`pdfjs-dist@${PDFJS.version}`);
  });
});
