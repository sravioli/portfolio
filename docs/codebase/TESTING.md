# Testing patterns

## 1) Test Stack and Commands

- Primary test framework: Node.js built-in `node:test`; Node.js 24+ is documented for development and used in CI.
- Assertion/mocking tools: `node:assert/strict`; DOM behavior is tested with local fixtures and mocked source modules.
- Commands:

```powershell
npm test
npm run check
npm run build
python -m unittest discover -s tests/tools
```

## 2) Test Layout

- Tests are organized under `tests/build/`, `tests/client/`, `tests/e2e/`, `tests/lib/`, `tests/nvim/`, and `tests/tools/`.
- JavaScript tests use `.test.mjs`; TypeScript tests use `.test.ts`; Python tests follow `unittest` conventions.
- Client tests use shared helpers under `tests/client/helpers/`.

## 3) Test Scope Matrix

| Scope | Covered? | Typical target | Notes |
|-------|----------|----------------|-------|
| Unit | Yes | Markdown transforms, catalog, state, commands, motions, storage, font tools | `tests/` |
| Integration | Partial | README source selection, build rendering helpers, DOM fixtures | Does not run a deployed or full production browser workflow |
| E2E | Partial | Chromium smoke tests for deep links, desktop finder navigation, and touch finder navigation | Does not cover the full keyboard, help, or visual interaction surface |

## 4) Mocking and Isolation Strategy

- Tests use temporary directories and restore environment variables in setup/teardown where needed (`tests/build/readmes.test.ts`).
- Client modules use DOM fixtures, stub modules, and isolated module imports (`tests/client/helpers/`).
- No live GitHub credentials or database are required by the unit tests.

## 5) Coverage and Quality Signals

- Coverage tool and threshold: `[TODO]` None configured in the inspected scripts or workflow.
- CI runs `npm run check`, `npm test`, `npm run build`, Python font tests, and Playwright smoke tests.
- `npm run test:e2e` requires a production build and installed Chromium.
- CI validates pull requests but only deploys on pushes to `main` or manual dispatch.

## 6) Evidence

- `package.json`
- `.github/workflows/deploy.yml`
- `.github/CONTRIBUTING.md`
- `playwright.config.ts`
- `tests/e2e/portfolio.spec.ts`
- `tests/build/markdown.test.ts`
- `tests/build/readmes.test.ts`
- `tests/client/helpers/`
- `tests/tools/`
- `docs/performance.md`
