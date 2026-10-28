# Coding Conventions

## 1) Naming Rules

| Item | Rule | Example | Evidence |
|------|------|---------|----------|
| Files | Mostly kebab-case; Astro routes follow file-based route syntax | `navigation-state.ts`, `[...slug].astro` | `src/` |
| Functions and variables | camelCase | `loadDocument`, `currentFolder` | `src/build/documents.ts`, `src/lib/navigation-state.ts` |
| Types and classes | PascalCase | `PortfolioDocument`, `NavigationState` | `src/build/documents.ts`, `src/lib/navigation-state.ts` |
| Constants | Upper snake case for module-level fixed values; camelCase for ordinary values | `REQUEST_TIMEOUT_MS`, `documentEntries` | `src/build/readmes.ts` |

## 2) Formatting and Linting

- Formatter: `[TODO]` No formatter configuration or format script is defined in the inspected repository files.
- Linter: `[TODO]` No linter configuration or lint script is defined.
- Type checking: TypeScript extends `astro/tsconfigs/strict` and enables unused-local/parameter checks.
- Commands: `npm run check`; `npm test`; `npm run build`.

## 3) Import and Module Conventions

- ES modules are used (`"type": "module"`).
- Imports are relative, normally include `.ts` extensions, and are grouped by source module; no TypeScript path alias is configured.
- Shared types are exported from their owning modules; no broad barrel-export convention was found.

## 4) Error and Logging Conventions

- Required DOM elements and invalid internal catalog keys throw explicit errors rather than silently returning a success-shaped value.
- README fetch failures use a configured cache with a warning or fail generation if no cache is available; repository-description API failures warn and use catalog descriptions.
- Browser-level unhandled errors and promise rejections reveal an error/reload UI.
- No general application logging framework is configured; build-time warnings use `console.warn`.
- Sensitive-data redaction policy beyond repository-managed GitHub secrets: `[TODO]`.

## 5) Testing Conventions

- Tests use Node's built-in `node:test` and `node:assert/strict`.
- Tests live under `tests/` in folders corresponding to source areas; TypeScript tests use `.test.ts`, JavaScript tests use `.test.mjs`.
- DOM-dependent modules use lightweight fixtures and source-module import helpers rather than a browser automation framework.
- Coverage threshold: `[TODO]` No coverage tool or threshold is configured.

## 6) Evidence

- `package.json`
- `tsconfig.json`
- `src/build/documents.ts`
- `src/build/readmes.ts`
- `src/client/main.ts`
- `tests/build/markdown.test.ts`
- `tests/lib/navigation-state.test.ts`
- `tests/client/helpers/dom-fixture.mjs`
