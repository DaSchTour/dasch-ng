# @dasch-ng/pdf-viewer

Angular standalone component for rendering PDF documents with [pdf.js](https://mozilla.github.io/pdf.js/). Drop-in replacement for [`ng2-pdf-viewer`](https://github.com/VadimDez/ng2-pdf-viewer) updated for Angular 21+, the signals API, zoneless change detection, and `pdfjs-dist` 6.

📚 **Full documentation:** [dasch.ng/libraries/pdf-viewer](https://dasch.ng/libraries/pdf-viewer)
🎮 **Live demo:** [dasch.ng/demos/pdf-viewer/](https://dasch.ng/demos/pdf-viewer/)
🔗 **API reference:** [dasch.ng/api/@dasch-ng/pdf-viewer/](https://dasch.ng/api/@dasch-ng/pdf-viewer/)

## Install

```bash
npm install @dasch-ng/pdf-viewer
# or
bun add @dasch-ng/pdf-viewer
```

## Quick start

```typescript
import { Component } from '@angular/core';
import { PdfViewerComponent } from '@dasch-ng/pdf-viewer';

@Component({
  selector: 'app-pdf',
  imports: [PdfViewerComponent],
  template: ` <pdf-viewer [src]="'/assets/sample.pdf'" [render-text]="true" [original-size]="false" style="width: 100%; height: 600px;" /> `,
})
export class PdfComponent {}
```

## Migration from `ng2-pdf-viewer`

Templates keep working: the selector `pdf-viewer` and all input and output names (`[src]`, `[render-text]`, `(after-load-complete)`, `(pageChange)`, ...) are unchanged. Change the import:

```diff
- import { PdfViewerComponent } from 'ng2-pdf-viewer';
+ import { PdfViewerComponent } from '@dasch-ng/pdf-viewer';
```

Outside of templates, check these points when coming from `ng2-pdf-viewer` 10.x:

Coming from `ng2-pdf-viewer` 11.0.0, which already has the standalone component and signal inputs, only [pdf.js version and worker](#pdf-js-version-and-worker) applies.

### No `PdfViewerModule`

The component is standalone only. Replace the module with the component in `imports`:

```diff
- import { PdfViewerModule } from 'ng2-pdf-viewer';
+ import { PdfViewerComponent } from '@dasch-ng/pdf-viewer';

  @Component({
-   imports: [PdfViewerModule],
+   imports: [PdfViewerComponent],
  })
```

### Inputs are signals, outputs are `OutputEmitterRef`

This only matters if you access the component instance in code, for example through `viewChild(PdfViewerComponent)`:

- Read inputs by calling them: `viewer.zoom()`, `viewer.page()`, `viewer.src()`.
- Inputs can no longer be assigned (`viewer.zoom = 2` does not compile). Set them through the template binding.
- Outputs have `subscribe()`, but no `pipe()`. Use `outputToObservable()` from `@angular/core/rxjs-interop` if you need an Observable.
- `pdfViewerContainer` is a signal as well, and the constructor takes no arguments (relevant for subclasses).

`pdfViewer`, `pdfLinkService`, `pdfFindController`, `eventBus`, `updateSize()` and `clear()` are unchanged.

### Peer dependencies

`@angular/core` `^21.0.0 || ^22.0.0` and `rxjs` `^7.0.0`.

### pdf.js version and worker

`ng2-pdf-viewer` 10.4.0 uses `pdfjs-dist` 4.8.69. This library pins a newer, exact `pdfjs-dist` version (see `dependencies` in its `package.json`).

- A self-hosted worker must be the file from that exact version. Replace an old `pdf.worker.min.mjs` in your assets.
- A version-keyed override such as `window['pdfWorkerSrc4.8.69']` no longer matches. Rename the key to the new version or use plain `window.pdfWorkerSrc`.
- If your app declares its own `pdfjs-dist` in a different version, two copies end up in `node_modules`. Align the version, or remove your own entry and let this library bring it in.
- Code that works with pdf.js objects directly (`PDFDocumentProxy`, `pdfViewer`, `eventBus`) runs against the newer pdf.js API. Check it against the pdf.js release notes.

See [Worker location](#worker-location) below.

## Worker location

`pdf.js` parses PDFs in a Web Worker. The worker file is shipped by `pdfjs-dist` (which is a dependency of this library). It is **not** bundled into `@dasch-ng/pdf-viewer` itself.

**Default (zero config):** the component loads the worker from `https://cdn.jsdelivr.net/npm/pdfjs-dist@<version>/legacy/build/pdf.worker.min.mjs`. Fine for prototyping, but it is a third-party request. For GDPR-friendly or offline production use, self-host instead.

**Self-host (recommended for production):**

1. Add the worker file to your app's `angular.json` `assets`:

   ```json
   {
     "glob": "pdf.worker.min.mjs",
     "input": "node_modules/pdfjs-dist/legacy/build",
     "output": "assets/pdfjs"
   }
   ```

2. Point the component at it before bootstrap, e.g. in `main.ts`:

   ```typescript
   (window as any).pdfWorkerSrc = new URL('assets/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
   bootstrapApplication(AppComponent, { providers: [...] });
   ```

The worker must be the exact `pdfjs-dist` version used by this library. If your app declares a different `pdfjs-dist` version, copy the worker from `node_modules/@dasch-ng/pdf-viewer/node_modules/pdfjs-dist/legacy/build` instead. CMaps and annotation icons still load from unpkg by default; use the `c-maps-url` input to self-host CMaps.

See the [docs site](https://dasch.ng/libraries/pdf-viewer#self-host) for the version-pinned override variant and the full rationale.

## Credits

Fork of [`ng2-pdf-viewer`](https://github.com/VadimDez/ng2-pdf-viewer) by **Vadym Yatsyuk** ([@VadimDez](https://github.com/VadimDez)) and its many contributors. The Angular 21 / pdfjs-dist 5 / signals upgrade was contributed by **Luqman-Ud-Din Muhammad** in [VadimDez/ng2-pdf-viewer#1228](https://github.com/VadimDez/ng2-pdf-viewer/pull/1228). Full upstream git history is preserved in this monorepo.

## License

[MIT](./LICENSE.md)
