# Technology stack

## 1) Runtime Summary

| Area | Value | Evidence |
|------|-------|----------|
| Primary languages | TypeScript, JavaScript, Astro components, Python build scripts | `package.json`, `src/`, `src/tools/` |
| Runtime + version | Node.js 24+ for development and CI; Python 3.14 for font processing | `.github/CONTRIBUTING.md`, `.github/workflows/deploy.yml` |
| Package manager | npm with lockfile v3 | `package-lock.json`, `package.json` |
| Module/build system | Native ES modules; Astro static-site build | `package.json`, `astro.config.mjs` |

## 2) Production Frameworks and Dependencies

| Dependency | Version | Role in system | Evidence |
|------------|---------|----------------|----------|
| Astro | `^7.4.2` | Static page generation, routes, and build-time API endpoints | `package.json`, `astro.config.mjs` |
| unified / remark / rehype | `^11.0.5` / `^11.0.0` / `^7.0.0` | Parse and transform Markdown into HTML | `package.json`, `src/build/markdown.ts` |
| lowlight | `^3.3.0` | Build-time syntax highlighting for supported languages | `package.json`, `src/build/markdown.ts` |
| web-tree-sitter + tree-sitter-wasms | `^0.20.8` / `^0.1.13` | Lua syntax highlighting during the build | `package.json`, `src/build/lua-highlight.ts` |
| hast-util-to-html / hast-util-to-string | `^9.0.5` / `^3.0.1` | HTML serialization and Markdown-tree text extraction | `package.json`, `src/build/markdown.ts` |

## 3) Development Toolchain

| Tool | Purpose | Evidence |
|------|---------|----------|
| TypeScript | Strict type-checking | `package.json`, `tsconfig.json` |
| Node.js `node:test` | Unit and module tests | `package.json`, `tests/` |
| Playwright | Chromium browser smoke tests | `package.json`, `playwright.config.ts`, `tests/e2e/` |
| Python fontTools and Brotli | Subset application fonts and verify generated font output | `src/tools/font-requirements.txt`, `.github/workflows/deploy.yml` |
| GitHub Actions | Type-check, test, build, and publish GitHub Pages | `.github/workflows/deploy.yml` |

## 4) Key Commands

```powershell
npm ci
npm run dev
npm run check
npm test
npm run build
npm run preview
npm run test:e2e
python -m unittest discover -s tests/tools
```

## 5) Environment and Config

- Astro site and base paths: `astro.config.mjs`; `PAGES_SITE_URL` and `PAGES_BASE_PATH`.
- Build-time GitHub access: optional `GITHUB_TOKEN`.
- Offline README inputs: `PORTFOLIO_README_DIR`; cached README fallback: `PORTFOLIO_README_CACHE_DIR`; set `PORTFOLIO_REQUIRE_LIVE_READMES=true` to disable stale fallback.
- TypeScript configuration: `tsconfig.json`, extending Astro's strict configuration.
- Deployment is static GitHub Pages output in `dist/`; there is no application server or container configuration.

## 6) Evidence

- `package.json`
- `package-lock.json`
- `astro.config.mjs`
- `tsconfig.json`
- `.github/CONTRIBUTING.md`
- `.github/workflows/deploy.yml`
- `src/tools/font-requirements.txt`
