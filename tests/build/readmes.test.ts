import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { find, rootEntry } from "../../src/lib/catalog.ts";
import { NO_README_SOURCE, ROOT_README_SOURCE, readmeSource } from "../../src/build/readmes.ts";

describe("readmeSource", () => {
  let fixtures: string;
  const environment = {
    dir: process.env.PORTFOLIO_README_DIR,
    cache: process.env.PORTFOLIO_README_CACHE_DIR,
    requireLive: process.env.PORTFOLIO_REQUIRE_LIVE_READMES,
    token: process.env.GITHUB_TOKEN,
  };
  const originalFetch = globalThis.fetch;

  before(async () => {
    fixtures = await mkdtemp(path.join(tmpdir(), "portfolio-readmes-"));
    await writeFile(path.join(fixtures, "chrono.md"), "\uFEFF# chrono\n");
    process.env.PORTFOLIO_README_DIR = fixtures;
    delete process.env.GITHUB_TOKEN;
  });

  after(async () => {
    for (const [name, value] of [
      ["PORTFOLIO_README_DIR", environment.dir],
      ["PORTFOLIO_README_CACHE_DIR", environment.cache],
      ["PORTFOLIO_REQUIRE_LIVE_READMES", environment.requireLive],
      ["GITHUB_TOKEN", environment.token],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    globalThis.fetch = originalFetch;
    await rm(fixtures, { recursive: true, force: true });
  });

  test("root uses the local introduction", async () => {
    assert.equal(await readmeSource(rootEntry), ROOT_README_SOURCE);
  });

  test("local documents are read from src/documents", async () => {
    assert.match(await readmeSource(find("nvim")!), /^# nvim\r?\n/);
    assert.match(await readmeSource(find("featured.md")!), /^# Featured\r?\n/);
    assert.notEqual(await readmeSource(find("nvim")!), NO_README_SOURCE);
  });

  test("published READMEs are read from fixtures without a BOM", async () => {
    assert.equal(await readmeSource(find("chrono")!), "# chrono\n");
  });

  test("missing published READMEs fail the build", async () => {
    await assert.rejects(readmeSource(find("wezterm")!));
  });

  test("fetches and refreshes the optional README cache", async () => {
    delete process.env.PORTFOLIO_README_DIR;
    process.env.PORTFOLIO_README_CACHE_DIR = fixtures;
    globalThis.fetch = async () => new Response("\uFEFF# Fresh README\n");

    assert.equal(await readmeSource(find("chrono")!), "# Fresh README\n");
    assert.equal(await readFile(path.join(fixtures, "chrono.md"), "utf8"), "# Fresh README\n");
  });

  test("uses a cached README after a fetch failure", async () => {
    delete process.env.PORTFOLIO_README_DIR;
    process.env.PORTFOLIO_README_CACHE_DIR = fixtures;
    process.env.PORTFOLIO_REQUIRE_LIVE_READMES = "false";
    await writeFile(path.join(fixtures, "chrono.md"), "\uFEFF# Cached README\n");
    globalThis.fetch = async () => {
      throw new Error("network unavailable");
    };

    assert.equal(await readmeSource(find("chrono")!), "# Cached README\n");
  });

  test("live-only mode fails instead of using a cached README", async () => {
    delete process.env.PORTFOLIO_README_DIR;
    process.env.PORTFOLIO_README_CACHE_DIR = fixtures;
    process.env.PORTFOLIO_REQUIRE_LIVE_READMES = "true";
    await writeFile(path.join(fixtures, "chrono.md"), "# Cached README\n");
    globalThis.fetch = async () => {
      throw new Error("network unavailable");
    };

    await assert.rejects(readmeSource(find("chrono")!), /network unavailable/);
  });

  test("plugin index lists every plugin with its catalog description offline", async () => {
    const source = await readmeSource(find("wezterm-plugins")!);
    assert.match(source, /^# WezTerm plugins\n/);
    for (const plugin of find("wezterm-plugins")!.children) {
      const owner = plugin.source?.owner ?? "sravioli";
      const repository = plugin.source?.repository ?? plugin.repository;
      assert.ok(
        source.includes(`- [${plugin.name}](https://github.com/${owner}/${repository}) — ${plugin.description}`),
        plugin.name,
      );
    }
  });
});
