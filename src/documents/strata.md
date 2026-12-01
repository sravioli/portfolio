# strata

Strata is a backend service that indexes and searches documents for multiple
tenants in one deployment. It is currently in beta and has no public stable
release.

**Source:** [github.com/sravioli/strata](https://github.com/sravioli/strata)

## Problem

Document search combines several hard boundaries: tenant data cannot cross,
revisions must settle predictably, and untrusted files must not gain access to
credentials or the network.

## Scope

The service supports document upload, revision processing, full-text search,
search snippets, revision status, and operator administration. It accepts
tokens from explicitly trusted identity providers and resolves them to one
tenant and account.

## Architecture

- Rust services built as a Cargo workspace
- PostgreSQL for tenant data, job coordination, migrations, and full-text search
- S3-compatible object storage for original documents
- A separate extraction process for untrusted PDF, Office, and CSV input
- OpenTelemetry for local and production observability

## Design decision

Authorization starts from one pure decision function in the core crate. The
shared PostgreSQL schema carries the tenant boundary. Together, they keep the
access rule readable and make each request prove which tenant scope it can use.

The extraction process receives one file and returns text locations. It has no
credentials and no network access.

## Quality

The repository enforces formatting, clippy warnings, dependency checks, secret
scans, CodeQL, tenant-isolation tests, and a line-coverage floor of 90 percent.

Strata is still evolving. The public documentation in the repository focuses
on constraints, architecture decisions, and test cases until a release and
README provide a stable operator guide.
