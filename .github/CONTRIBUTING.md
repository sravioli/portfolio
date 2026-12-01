# Contributing

Thanks for your interest in improving this project.

## Before you start

- Search existing issues and pull requests to avoid duplicates.
- Keep changes focused and reviewable.
- Use clear, conventional commit messages when committing locally.

## Development setup

1. Install Node.js 24 or later, then install dependencies:
   - `npm ci`
2. Run the development server:
   - `npm run dev`
3. Type-check:
   - `npm run check`
4. Run tests:
   - `npm test`
   - Unit tests use the built-in `node:test` runner. Browser smoke tests use Playwright.
5. Build the static site into `dist/`, then preview it:
   - `npm run build`
   - `npm run preview`

Production builds also subset Fira Code from generated page content. Install Python
3.14 and the font tools before running `npm run build`:

```powershell
python -m pip install -r .\src\tools\font-requirements.txt
```

Builds fetch the catalog's external READMEs from GitHub. Set
`PORTFOLIO_README_CACHE_DIR` to a directory to cache successful downloads and use
them with a warning if a later fetch fails. Set
`PORTFOLIO_REQUIRE_LIVE_READMES=true` to require fresh remote content. For
deterministic offline builds, point `PORTFOLIO_README_DIR` at a directory with one
`<repository>.md` file per external catalog entry; fixture files take precedence
over the cache. Edit `src/build/readmes.ts` to change the root README. See
[README snapshots](../docs/readme-snapshots.md) for the content pipeline and
[performance](../docs/performance.md) for payload measurements.

Pull requests and pushes to `main` run type-checking, unit tests, a production
build, and browser smoke tests. Production deploys only for published GitHub
Releases with stable `MAJOR.MINOR.PATCH` tags without a `v` prefix. The workflow
rebuilds the release tag, then waits for approval in the `github-pages` environment.

Before publishing a release, run `npm run check`, `npm test`, and `npm run build`.
To inspect the generated site, run `npm run preview`. Browser tests require a
successful production build and Chromium:

```powershell
npm run build
npx playwright install chromium
npm run test:e2e
```

The symbol font is subset to the glyphs used in `src/`. After adding or removing a
Nerd Font icon, regenerate it with Python 3.14:

```powershell
python -m pip install -r .\src\tools\font-requirements.txt
python .\src\tools\subset-symbol-font.py
python -m unittest discover -s .\tests\tools
```

## Coding expectations

- Follow the repository conventions and existing patterns.
- Add or update tests for behavior changes.
- Avoid unrelated formatting-only changes in functional pull requests.

## Pull request checklist

- [ ] The change is scoped to a single purpose.
- [ ] Tests were added or updated when behavior changed.
- [ ] `npm run check`, `npm test`, and `npm run build` pass locally.
- [ ] README/docs were updated when user-facing behavior changed.

## Reporting bugs

Use the bug report issue template and include:

- Reproduction steps
- Expected behavior
- Actual behavior
- Relevant logs/screenshots

## Security issues

Do not open public issues for vulnerabilities. Follow the [security policy](SECURITY.md).
