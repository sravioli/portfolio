# External integrations

## 1) Integration Inventory

| System | Type (API/DB/Queue/etc) | Purpose | Auth model | Criticality | Evidence |
|--------|---------------------------|---------|------------|-------------|----------|
| GitHub raw content | HTTPS content source | Fetch external project README files during static generation | Public raw URLs; no token configured for these requests | High for build completion | `src/build/readmes.ts`, `src/lib/github-urls.ts` |
| GitHub Repositories API | HTTPS REST API | Retrieve descriptions for the plugin index | Optional `GITHUB_TOKEN`; catalog descriptions are fallback | Medium | `src/build/readmes.ts`, `.github/workflows/deploy.yml` |
| GitHub Pages | Static hosting/deployment | Publish generated site from `dist/` | GitHub Actions Pages permissions and OIDC deployment | High | `.github/workflows/deploy.yml` |
| GitHub Actions cache | CI cache | Preserve fetched README sources across builds for stale-on-fetch-failure fallback | Workflow cache action; pull requests restore but do not save | Medium | `.github/workflows/deploy.yml`, `src/build/readmes.ts` |

## 2) Data Stores

| Store | Role | Access layer | Key risk | Evidence |
|-------|------|--------------|-------------|----------|
| Build output and source files | Static page/content source and generated artifact | Astro routes and `src/build/` | External content is snapshotted at build time | `src/build/documents.ts`, `docs/readme-snapshots.md` |
| Browser local storage | Persist user interface preferences | `src/client/storage.ts` | Per-browser state is not synchronized across devices | `src/client/storage.ts` |
| Browser session caches | Reuse fetched fragments and raw text for the current page session | `src/client/text-cache.ts`, `src/client/app.ts` | Cache is in-memory and lost on reload | `src/client/text-cache.ts` |
| GitHub Actions cache | Retain copies of remote README sources between CI runs | `PORTFOLIO_README_CACHE_DIR` in the build | Stale content is used only after a live fetch failure and is logged | `.github/workflows/deploy.yml`, `src/build/readmes.ts` |

No database, message queue, or server-side persistence layer was found.

## 3) Secrets and Credentials Handling

- `GITHUB_TOKEN` is supplied by GitHub Actions for the build and is optional locally.
- No committed `.env.example` or equivalent environment template was found.
- No API credentials are required for browser visitors; README content is emitted into static assets.

## 4) Reliability and Failure Behavior

- GitHub fetches have a 30-second timeout and non-success HTTP responses throw.
- A failed external README fetch uses the repository-specific cached copy when configured and warns; without a cache, the original fetch failure fails the build. `PORTFOLIO_REQUIRE_LIVE_READMES=true` disables stale fallback.
- The repository-description request is attempted once per build, warns on failure, and falls back to descriptions in `src/lib/catalog.ts`.
- Offline builds can use `PORTFOLIO_README_DIR` fixtures; the workflow uses `PORTFOLIO_README_CACHE_DIR` with a GitHub Actions cache.
- No retry/backoff or circuit breaker is present.

## 5) Observability for Integrations

- Build failures and warning messages are visible in GitHub Actions logs.
- No metrics, distributed tracing, or external monitoring integration was found.
- Production cache/compression headers are not verified by local preview; `docs/performance.md` calls out that limitation.

## 6) Evidence

- `src/build/readmes.ts`
- `src/build/documents.ts`
- `src/lib/github-urls.ts`
- `src/client/storage.ts`
- `src/client/text-cache.ts`
- `.github/workflows/deploy.yml`
- `docs/readme-snapshots.md`
- `docs/performance.md`
