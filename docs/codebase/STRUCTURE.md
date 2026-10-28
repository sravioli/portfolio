# Codebase Structure

## 1) Top-Level Map

| Path | Purpose | Evidence |
|------|---------|----------|
| `src/pages/` | Astro routes: static pages plus rendered-fragment and raw-Markdown endpoints | `src/pages/` |
| `src/layouts/` | Shared HTML document and portfolio shell | `src/layouts/Base.astro`, `src/layouts/Shell.astro` |
| `src/build/` | Build-time README loading, Markdown rendering, help parsing, and page models | `src/build/` |
| `src/lib/` | Shared catalog, navigation, URL, formatting, and view-model logic | `src/lib/` |
| `src/client/` | Browser entry point, app controller, rendering helpers, storage, and interaction helpers | `src/client/` |
| `src/nvim/` | Vim/Neovim-style keymaps, commands, motions, cursor, and picker behavior | `src/nvim/` |
| `src/documents/`, `src/help/` | Locally authored documents and user-facing help text | `src/documents/`, `src/help/` |
| `src/styles/`, `src/fonts/`, `public/` | Application styles, source font, and static assets | `src/styles/`, `src/fonts/`, `public/` |
| `src/tools/` | Python scripts for font subsetting | `src/tools/` |
| `tests/` | Node unit tests, Playwright browser smoke tests, and Python font tests | `tests/`, `playwright.config.ts` |
| `docs/` | Design notes, performance measurements, README pipeline documentation | `docs/` |
| `.github/` | Contribution/security guidance, issue/PR templates, Pages deployment workflow | `.github/` |

## 2) Entry Points

- Main build configuration: `astro.config.mjs`; `npm run dev`, `npm run build`, and `npm run preview` select the Astro commands.
- Browser entry: `src/client/main.ts`, imported by `src/layouts/Shell.astro`.
- Static route entry points: `src/pages/index.astro`, `src/pages/[...slug].astro`, and `src/pages/help/[...page].astro`.
- Generated content endpoints: `src/pages/fragments/[key].html.ts`, `src/pages/raw/[key].md.ts`, and help-fragment routes.
- Secondary build tooling: `src/tools/subset-symbol-font.py` and `src/tools/subset-fira-font.py`.

## 3) Module Boundaries

| Boundary | What belongs here | What must not be here |
|----------|-------------------|------------------------|
| `src/build/` | Filesystem/network reads and transformations performed during static generation | Browser event handling |
| `src/lib/` | Framework-independent catalog, state, URL, and rendering helpers | Direct DOM lifecycle or build-time filesystem work |
| `src/client/` and `src/nvim/` | Browser behavior and interaction state | Runtime server/API persistence |
| `src/pages/` and `src/layouts/` | Astro route composition and HTML shell | Duplicate Markdown/catalog business logic |
| `tests/` | Unit tests grouped by the source area under test | Production modules |

## 4) Naming and Organization Rules

- Source is organized mainly by technical responsibility (`build`, `client`, `lib`, `nvim`) rather than by business feature.
- TypeScript and JavaScript module filenames generally use kebab-case; exported types and classes use PascalCase; functions and values use camelCase.
- Astro's file-based routing uses route files such as `[...slug].astro` and `[key].html.ts`.
- Imports use relative paths with explicit `.ts` extensions in source modules; no path aliases are configured.

## 5) Evidence

- `package.json`
- `astro.config.mjs`
- `src/pages/`
- `src/layouts/Shell.astro`
- `src/client/main.ts`
- `src/build/documents.ts`
- `src/lib/catalog.ts`
- `tests/`
