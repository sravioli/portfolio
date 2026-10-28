# Architecture

## 1) Architectural Style

- Primary style: build-time static site generation with a small, stateful browser client.
- Why: Astro emits static HTML and content endpoints; the browser client enhances the shell for navigation, search, help, and keyboard/touch controls. There is no request-time application server or database.
- Primary constraints: builds require the catalog and Markdown sources to be available; interactive state is browser-local; deployment serves only generated static files.

## 2) System Flow

```text
Astro route -> catalog/static paths -> README source -> Markdown transforms/sanitizer
           -> page model + shared shell -> generated HTML and content endpoints
           -> client controller -> browser navigation and interactions
```

1. `src/pages/[...slug].astro` enumerates `documentEntries()` and creates a static page per catalog entry.
2. `src/build/documents.ts` loads each document once per build. `src/build/readmes.ts` chooses local content, offline fixtures, or GitHub-hosted README sources.
3. `src/build/markdown.ts` parses Markdown, rewrites links, sanitizes untrusted HTML, adds site-specific features, and serializes HTML.
4. `src/build/model.ts` creates a `ViewModel`; `src/layouts/Shell.astro` and `src/lib/view.ts` render the common page shell.
5. Fragment and raw-Markdown routes reuse `documentAssetPaths()` and `loadDocument()`, keeping their document keys and content aligned with the full pages.
6. `src/client/main.ts` starts `src/client/app.ts`, which owns browser navigation state and fetches static fragments as needed; `src/nvim/` supplies the editor-like input behavior.

## 3) Layer/Module Responsibilities

| Layer or module | Owns | Must not own | Evidence |
|-----------------|------|--------------|----------|
| `src/pages/`, `src/layouts/` | Route composition and page shell | Client-side navigation policy | `src/pages/[...slug].astro`, `src/layouts/Shell.astro` |
| `src/build/` | Build-time source loading, content rendering, and page models | Browser event handling | `src/build/documents.ts`, `src/build/readmes.ts`, `src/build/markdown.ts` |
| `src/lib/` | Catalog and shared framework-independent state/view helpers | Network access to GitHub | `src/lib/catalog.ts`, `src/lib/navigation-state.ts`, `src/lib/view.ts` |
| `src/client/` | Browser lifecycle, rendering updates, cache, storage, finder, theme | Persistent server state | `src/client/main.ts`, `src/client/app.ts`, `src/client/finder.ts` |
| `src/nvim/` | Keyboard mapping, commands, cursor and motion behavior | Static page generation | `src/nvim/commands.ts`, `src/nvim/keymap.ts`, `src/nvim/nvim-cursor.js` |

## 4) Reused Patterns

| Pattern | Where found | Why it exists |
|---------|-------------|---------------|
| Shared promise cache | `src/build/documents.ts`, `src/build/help.ts`, `src/build/readmes.ts` | Avoid duplicate work while Astro generates multiple pages/endpoints in one build |
| Shared static path/data source | `src/build/documents.ts` | Keep full pages, fragments, and raw Markdown aligned |
| View model and region patching | `src/lib/view.ts`, `src/client/dom.ts`, `src/client/app.ts` | Keep initial server-rendered output and interactive updates on a common rendering model |
| Explicit navigation state | `src/lib/navigation-state.ts` | Centralize document, folder, help, and command state |
| Allowlist sanitization | `src/build/markdown.ts` | Render external README HTML while removing unsafe tags, attributes, and URL schemes |

## 5) Known Architectural Risks

- External README fetches are part of the production build. A configured cache can supply stale content after a fetch failure; without a cache, the failure blocks the build. See `src/build/readmes.ts` and `docs/readme-snapshots.md`.
- The high-interaction browser client has targeted Playwright smoke coverage, but not a comprehensive end-to-end suite. See `playwright.config.ts`, `tests/e2e/`, and `docs/performance.md`.

## 6) Evidence

- `astro.config.mjs`
- `src/pages/[...slug].astro`
- `src/layouts/Shell.astro`
- `src/build/documents.ts`
- `src/build/readmes.ts`
- `src/build/markdown.ts`
- `src/client/app.ts`
- `src/lib/navigation-state.ts`
- `.github/workflows/deploy.yml`
