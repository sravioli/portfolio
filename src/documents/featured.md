# Featured

Three projects worth a closer look. For each one: the problem, where to see
it, what I did, and one technical decision I would make again. All are
solo projects, so "my contribution" means design, implementation, tests, and
release tooling.

## strata

**Status.** Beta. The repository contains working services and tests, but the
project does not have a stable public release yet.

**Problem.** Multi-tenant document search needs a strict isolation boundary,
durable revision handling, and safe extraction before it can return useful
results.

**Demonstration.** [strata](strata/) and its
[repository](https://github.com/sravioli/strata).

**My contribution.** A Rust backend for document upload, revision processing,
PostgreSQL-backed search, S3-compatible storage, trusted identity providers,
and per-tenant authorization. Extraction runs in a separate sandbox without
credentials or network access.

**Technical decision.** Put authorization in one pure decision function and
keep the tenant boundary in the shared database schema. The same rule covers
the authorization behavior, while the database and integration tests cover the
system around it.

## chrono

**Problem.** Lua 5.1 and LuaJIT have no standard benchmarking tool, and
`os.clock` measures CPU time, which hides I/O and sleeps and has coarse
resolution on some platforms.

**Demonstration.** [chrono](chrono/) and its
[repository](https://github.com/sravioli/chrono).

**My contribution.** A zero-dependency benchmarking engine: warm-up
iterations, mean, median, standard deviation, p95 and p99, text, pretty and
JSON reports, a CLI, out-of-process runs for isolation, and optional JIT trace
statistics on LuaJIT.

**Technical decision.** Two timers, selectable per run: wall-clock time,
read at high resolution through the FFI on LuaJIT or through the optional
`chrono-clock` C module, and CPU time through `os.clock`. The core stays pure
Lua with nothing to compile, and precise wall-clock timing is opt-in where
the runtime allows it.

## chord.wz

**Problem.** WezTerm key bindings are verbose tables, and the information a
user needs to discover them (hints, a command list, help) usually lives
somewhere else and drifts out of date.

**Demonstration.** [chord.wz](wezterm-plugins/chord.wz/) and its
[repository](https://github.com/sravioli/chord.wz). It is listed in
[awesome-wezterm](https://github.com/michaelbrusegard/awesome-wezterm).

**My contribution.** Vim-style notation such as `<C-S-v>` and `<leader>p`,
modal key tables with labels and colours, paginated hint bars, a searchable
command picker, a help overlay, user overrides, and conflict diagnostics.

**Technical decision.** Keep mode metadata next to the mappings. The same
definitions generate the bindings, the hint bar, the command picker, and the
help overlay, so documentation cannot drift from behaviour. Optional
dependencies degrade gracefully: without
[ribbon.wz](https://github.com/sravioli/ribbon.wz) (archived), labels fall back
to `wezterm.format`, and without [log.wz](https://github.com/sravioli/log.wz)
(archived), logging falls back to WezTerm's own functions.
