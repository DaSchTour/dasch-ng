# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

This is an Nx monorepo containing Angular libraries and utilities. The repository uses independent versioning for publishable packages with automated releases to npm.

**Documentation Site:** [dasch.ng](https://dasch.ng) - VitePress documentation with TypeDoc API reference

## Common Commands

### Build

```bash
# Build all projects
nx run-many -t build

# Build a specific project
nx build <project-name>

# Example: build the gravatar library
nx build gravatar
```

### Test

All projects use **Vitest**:

- **Angular libraries/apps** use the `@nx/angular:unit-test` executor (Angular's official Vitest integration)
- **Non-Angular libraries** (rxjs-operators, web-utils, decorators, postcss-custom-container, build-tools) get an inferred `test` target from the `@nx/vitest` plugin (runs `vitest` with their `vite.config.*` or `vitest.config.*`)
- Jest and Karma have been removed from the workspace

```bash
# Run all tests
nx run-many -t test

# Run tests for a specific project
nx test <project-name>

# Run tests with coverage
nx test <project-name> --coverage

# Update snapshots
nx test <project-name> --updateSnapshot
# Or for projects with update configuration:
nx test <project-name>:update

# Run only tests whose name matches a pattern (Angular projects)
nx test <project-name> --filter=<pattern>
```

### Lint

```bash
# Lint all projects
nx run-many -t lint

# Lint a specific project
nx lint <project-name>

# Lint with auto-fix
nx lint <project-name> --fix
```

### Format

```bash
# Format all files (respects .prettierignore)
nx format:write

# Format specific files
nx format:write --files=path/to/file.ts
```

### Release

```bash
# Preview version bump and changelog
nx release --dry-run

# Create release (runs build, version, tag, and publish)
nx release

# Skip publish step
nx release --skip-publish
```

### Documentation

```bash
# Start documentation dev server
bun run docs:dev

# Build documentation for production
bun run docs:build

# Preview production build
bun run docs:preview

# Generate TypeDoc API documentation
nx run docs:typedoc
```

The documentation site (dasch.ng) is built with VitePress and TypeDoc, located in `apps/docs/`.

## Architecture

### Monorepo Structure

The repository follows an Nx workspace pattern with libraries organized by domain:

```text
libs/
├── build-tools/         # Build and CI tooling (Vite plugin, SSR bundle check, i18n checker), Node only
├── decorators/          # TypeScript decorators
├── gravatar/            # Gravatar hash generation (Angular)
├── material/
│   └── right-sheet/     # Angular Material right-side sheet component
├── ng/
│   ├── intersection-observer/ # Angular IntersectionObserver wrapper
│   ├── json-viewer/        # JSON viewer component (Angular)
│   ├── keyboard-shortcuts/ # App-wide keyboard shortcuts, platform-aware labels (Angular)
│   ├── mutation-observer/  # Angular MutationObserver wrapper
│   ├── pdf-viewer/         # PDF viewer component, fork of ng2-pdf-viewer (Angular)
│   ├── resize-observer/    # Angular ResizeObserver wrapper
│   ├── route-signals/      # Route state as signals (Angular)
│   ├── unsaved-changes/    # Leave-page protection: router guard, beforeunload (Angular)
│   ├── testing/            # Helpers for Vitest-based Angular tests
│   └── utils/              # Angular utilities (pipes, helpers)
├── rxjs/
│   └── operators/       # Custom RxJS operators (Vite-based)
├── validators/          # Form validators
└── web-utils/           # Web utilities (SVG conversion, downloads, file handling)
```

Demo applications live under `apps/`:

```text
apps/
├── docs/                # VitePress documentation site (dasch.ng)
└── pdf-viewer-demo/     # Standalone Angular demo for @dasch-ng/pdf-viewer
                        # Built into apps/docs/public/demos/pdf-viewer/
                        # for deployment under https://dasch.ng/demos/pdf-viewer/
```

### Library Types

**Angular Libraries** (using `@nx/angular:package`):

- Built with ng-packagr
- Use Vitest via `@nx/angular:unit-test` (Angular's official test runner integration)
- Have `ng-package.json` configuration
- Examples: route-signals, pdf-viewer, gravatar, json-viewer, ng-utils, material-right-sheet, validators

**Vite Libraries** (inferred `build` target from `@nx/vite/plugin`, runs `vite build`):

- Built with Vite
- Use Vitest (inferred `test` target from the `@nx/vitest` plugin) for testing
- Standalone TypeScript/JavaScript utilities
- Examples: rxjs-operators, web-utils, decorators, postcss-custom-container, build-tools (built with `@nx/esbuild`, ESM only, has a `bin`)

### Library Boundaries

Check new code against these rules before choosing a library. Dependencies only point downwards: Angular libraries may use framework-free libraries, never the other way round.

**1. Framework-free** (no Angular imports, usable in any web or Node project)

| Library                    | Scope                                                                                                                    | Allowed dependencies               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| `web-utils`                | Browser and plain TypeScript helpers: files, downloads, URLs, strings (slug, redaction), parsing (`Content-Disposition`) | none                               |
| `rxjs-operators`           | RxJS operators                                                                                                           | `rxjs`, `@fxts/core`               |
| `decorators`               | TypeScript method/class decorators                                                                                       | `rxjs`, `@fxts/core`               |
| `postcss-custom-container` | PostCSS plugin                                                                                                           | `postcss`                          |
| `build-tools`              | Node-only build and CI tooling: Vite plugin for build info, SSR bundle check, i18n checker, CLI (`bin`)                  | `vite` (optional peer, types only) |

**2. Angular, general purpose** (`@angular/core`, `@angular/common`, `@angular/platform-browser` only)

| Library    | Scope                                                                                                                                                      |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ng-utils` | Pipes (formatting with `Intl`, text, collections, type checks), small attribute directives without a topic of their own, DI helpers, event manager plugins |

**3. Angular, one topic each** (may add the Angular package that topic needs)

| Library                                                         | Scope                                                                                                          | Extra dependencies                  |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `route-signals`                                                 | Router state as signals, signals written back to the URL                                                       | `@angular/router`                   |
| `unsaved-changes`                                               | Leave-page protection: `CanDeactivateFn` guard, replaceable confirm, `beforeunload` directive                  | `@angular/router`, `@angular/forms` |
| `validators`                                                    | Form validators (`ValidatorFn` plus directive)                                                                 | `@angular/forms`                    |
| `resize-observer`, `mutation-observer`, `intersection-observer` | One browser observer API each, as service plus directive                                                       | —                                   |
| `gravatar`                                                      | Gravatar URLs, pipe, directive                                                                                 | —                                   |
| `keyboard-shortcuts`                                            | App-wide shortcut registry (one document listener), platform detection and labels, pipe                        | `@angular/common`                   |
| `testing`                                                       | Helpers for Vitest-based Angular tests: snapshot serializer, `flushUI`, jsdom stubs                            | `vitest`                            |
| planned: file handling                                          | Download service/directive, file drop and file select, `ControlValueAccessor` for files; builds on `web-utils` | `@angular/forms`                    |

**4. Angular components** (own UI and styles)

`json-viewer`, `pdf-viewer`, `material-right-sheet` (`@angular/material`, `@angular/cdk`).

**Placement rules**

- Logic that is useful without Angular goes into a framework-free library; the Angular library only wraps it (pipe, directive, service).
- A pipe or directive belongs in `ng-utils` unless it needs an Angular package beyond core/common/platform-browser or belongs to a topic that has its own library.
- A new topic library is worth it when it has several exports with a shared purpose or needs its own peer dependency. A single helper goes into an existing library.
- No new third-party dependencies for things the platform can do (`Intl`, `structuredClone`, native array methods instead of lodash, luxon or date-fns).
- No app- or design-system-specific code: no selector prefixes of other projects, no Tailwind or daisyUI classes, no hard-coded UI texts or `$localize` IDs.

### Testing Setup

- **Angular projects**: `@nx/angular:unit-test` executor, no per-project Vitest config needed
  - Tests run in jsdom by default; `tsconfig.spec.json` sets `"types": ["vitest/globals"]`
  - `material-right-sheet` runs in headless Chromium (Vitest browser mode via Playwright) because its tests need real layout and focus behaviour
  - `material-right-sheet` also uses `fakeAsync()`: its `src/test-setup.ts` loads `zone.js/plugins/vitest-patch`, and the helper target `test-zone-env` supplies the `zone.js` polyfill (library build targets have none)
- **Non-Angular projects**: inferred `test` target (`@nx/vitest` plugin) with a `test` block in the project's `vite.config.*`; the root `vitest.config.ts` lists them via `test.projects`
- Angular component tests may use `@ngneat/spectator/vitest` for cleaner test setup

### Release Process

The repository uses Nx Release with independent versioning:

- Each library maintains its own version
- Releases are tagged as `{projectName}/{version}`
- Conventional commits determine version bumps
- GitHub releases are created automatically
- Published packages: gravatar, unsaved-changes, material-right-sheet, ng-utils, rxjs-operators, web-utils, prime-supplements

### Package Manager

Uses **bun** as the package manager (configured in `nx.json`).

## Development Patterns

### Project Configuration

Each library has a `project.json` that defines:

- Build executor (Angular package or Vite)
- Test executor and configuration
- Lint settings
- Publish configuration (for publishable libraries)

### TypeScript Configuration

Libraries follow this tsconfig pattern:

- `tsconfig.json`: Base configuration
- `tsconfig.lib.json`: Library build configuration
- `tsconfig.spec.json`: Test configuration
- `tsconfig.lib.prod.json`: Production build (Angular libraries only)

### Angular Conventions

- **Component Prefixes**: Use library-specific prefixes that describe the library's purpose, not generic repository prefixes
  - ✅ Preferred: Library-specific prefixes (e.g., `json` for json-viewer, `gravatar` for gravatar library)
  - ⚠️ Avoid: Generic repository prefixes (e.g., `dasch-ng`) - only use for generic/shared libraries
  - Examples:
    - `json-viewer` library → prefix: `json` → selector: `<json-viewer>`
    - `gravatar` library → prefix: `gravatar` → selector: `<gravatar-avatar>`
    - Material extensions → prefix: `mat` → selector: `<mat-right-sheet>`
- Style: SCSS
- Type separator: `.` (e.g., `auth.guard.ts`)
- Standalone components preference is disabled (`@angular-eslint/prefer-standalone: off`)

### Nx Module Boundaries

The ESLint configuration enforces buildable library dependencies:

- Libraries can only depend on buildable libraries
- Prevents circular dependencies
- Ensures clean module boundaries

<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `nx run`, `nx run-many`, `nx affected`) instead of using the underlying tooling directly
- You have access to the Nx MCP server and its tools, use them to help the user
- When answering questions about the repository, use the `nx_workspace` tool first to gain an understanding of the workspace architecture where applicable.
- When working in individual projects, use the `nx_project_details` mcp tool to analyze and understand the specific project structure and dependencies
- For questions around nx configuration, best practices or if you're unsure, use the `nx_docs` tool to get relevant, up-to-date docs. Always use this instead of assuming things about nx configuration
- If the user needs help with an Nx configuration or project graph error, use the `nx_workspace` tool to get any errors

<!-- nx configuration end-->

## Best Practices for Claude Code

### Angular Best Practices

**CRITICAL**: Before writing or modifying ANY Angular code, ALWAYS use the Angular MCP tools to learn current best practices:

- **`mcp__angular-cli__get_best_practices`** - Get version-specific Angular coding standards
  - Call with `workspacePath` (from `list_projects`) for project-specific guidance
  - Call without parameters for general best practices
  - Covers: components, templates, state management, control flow, etc.

- **`mcp__angular-cli__search_documentation`** - Search official Angular docs
  - Use when you need specific Angular API documentation
  - Always prefer official docs over assumed knowledge

- **`mcp__angular-cli__find_examples`** - Find modern Angular code examples
  - Use for new/updated Angular features
  - Get ground-truth implementation patterns

**Why this is critical**:

- Angular evolves rapidly with new syntax and patterns
- Documentation examples must use current best practices (e.g., `@if/@for/@switch` instead of `*ngIf/*ngFor/*ngSwitch`)
- Version-specific guidance ensures compatibility
- Outdated patterns confuse users and fail in newer Angular versions

**Example workflow**:

1. Run `mcp__angular-cli__list_projects` to get workspace path
2. Run `mcp__angular-cli__get_best_practices` with workspace path
3. Apply the returned best practices to your code
4. Use `mcp__angular-cli__search_documentation` or `mcp__angular-cli__find_examples` for specific features

### Pre-Commit Checklist

**IMPORTANT**: Before committing any code changes, ALWAYS run the following commands:

```bash
# 1. Run lint with auto-fix on all projects
bunx nx run-many -t lint --fix

# 2. Format all files
bunx nx format:write

# 3. Then commit your changes
git add .
git commit -m "your commit message"
git push
```

**Why this is critical**:

- The CI pipeline will fail if code is not properly linted and formatted
- Running these commands locally catches issues before they reach CI
- Ensures code quality and consistency across the repository

### CI Test Configuration

- The GitHub Actions workflow runs `nx affected -t lint`, `nx affected -t test -c ci` and `nx affected -t build -c production`
- Tasks are distributed to Nx Agents; their init steps install the Playwright browsers needed by browser-mode tests

### Testing Strategy

- Run `nx test <project-name>` locally; browser-mode tests start headless Chromium automatically
- Always verify tests pass locally before pushing

#### Angular Router Testing Best Practices

**CRITICAL**: When testing Angular components that use Router or ActivatedRoute:

- ❌ **DO NOT mock ActivatedRoute** - Mocking Angular's router leads to brittle tests that don't reflect real behavior
- ✅ **DO use RouterTestingHarness** - Use Angular's official testing utilities instead:
  - Import `provideRouter` from `@angular/router`
  - Import `RouterTestingHarness` from `@angular/router/testing`
  - Configure real routes in `TestBed.configureTestingModule` using `provideRouter`
  - Use `RouterTestingHarness.create()` to navigate to routes
  - Test components in their natural routing context

**Example:**

```typescript
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

describe('MyComponent', () => {
  it('should read route parameter', async () => {
    await TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'user/:id', component: MyComponent }])],
    });

    const harness = await RouterTestingHarness.create('/user/123');
    const component = harness.routeNativeElement!.querySelector('my-component');
    // Test component behavior with real routing
  });
});
```

**References:**

- [Angular Router Testing Documentation](https://angular.dev/guide/routing/testing)
- [Write better tests without Router mocks/stubs](https://blog.angular.dev/write-better-tests-without-router-mocks-stubs-bf5fc95c1c57)

#### Test Configuration Guidelines

**IMPORTANT**: Do NOT modify test configurations without explicit user request or when fixing specific errors:

- Angular 21+ ships an integrated Vitest runner (`@nx/angular:unit-test`)
- Test configurations (`vite.config.*`, `vitest.config.ts`, `project.json` test targets) are already correctly set up
- Angular's testing infrastructure handles configuration automatically
- Only modify test configuration when:
  1. The user explicitly requests a configuration change
  2. You are fixing a specific test configuration error
  3. You are adding a new library and need to set up testing for the first time

**When writing or updating tests:**

- Focus on test content and logic, not configuration
- Use existing test setup patterns in the library
- Keep test files in the `src/lib/` directory alongside the code they test
- Follow the naming convention: `*.spec.ts`

### Documentation Requirements

**CRITICAL**: When creating new libraries or adding new functionality, you MUST update the documentation:

#### For New Libraries

When creating a new library, you must:

1. **Create a library documentation page** in `apps/docs/libraries/<library-name>.md`
   - Follow the structure of existing library docs (e.g., `rxjs-operators.md`, `json-viewer.md`)
   - Include: Installation, Features, Basic Usage, API Reference, Examples, Credits/License
   - Add code examples with proper syntax highlighting
   - Include links to the TypeDoc API reference

2. **Update VitePress navigation** in `apps/docs/.vitepress/config.mts`
   - Add the library to the appropriate sidebar section (`/libraries/` and `/api/`)
   - Place it alphabetically within its category (Angular Libraries or TypeScript Libraries)
   - Ensure both the user guide link and API reference link are added

3. **Generate TypeDoc documentation**
   - Run `nx run docs:typedoc` to generate API documentation
   - Verify that TypeDoc files are created in `apps/docs/api/@dasch-ng/<library-name>/`

4. **Update this CLAUDE.md file**
   - Add the library to the monorepo structure diagram if it's a new category
   - Update the library types section with examples if applicable
   - Update any relevant testing information

#### For New Features/Functions

When adding new functionality to existing libraries:

1. **Update the library documentation page**
   - Add examples for the new feature
   - Update the API tables with new parameters/options
   - Add use case examples if applicable

2. **Regenerate TypeDoc**
   - Run `nx run docs:typedoc` to update API documentation
   - Verify the new features appear in the generated docs

3. **Update README files**
   - Keep the library's `README.md` in sync with the documentation site
   - README should have basic usage; full docs go on the site

#### Documentation Standards

- Use TypeScript code blocks with proper syntax highlighting
- Include realistic, runnable examples
- Document all public APIs with JSDoc comments in code
- Use clear, concise language
- Include "Why" and "When to use" sections for features
- Cross-reference related features and libraries
- Always include links to API reference and source code

#### Verification Checklist

Before committing documentation changes:

- [ ] Library appears in VitePress navigation
- [ ] Documentation page follows established patterns
- [ ] All code examples are tested and valid
- [ ] TypeDoc API documentation is generated and linked
- [ ] Cross-references are correct and not broken
- [ ] Documentation builds without errors (`bun run docs:build`)
- [ ] Preview documentation locally (`bun run docs:dev`) to verify
