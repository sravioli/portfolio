import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { allEntries, isRoot } from "../../src/lib/catalog.ts";
import { search } from "../../src/lib/file-search.ts";

describe("FileSearch", () => {
  test("search empty query includes every catalog entry once", () => {
    const results = search("");

    assert.equal(results.length, allEntries().length - 1);
    assert.equal(new Set(results.map((result) => result.path)).size, results.length);
    assert.ok(results.every((result) => !isRoot(result.entry)));
    assert.ok(results.some((result) => result.path === "wezterm-plugins/memo.wz/.github/readme.md"));
    assert.ok(results.some((result) => result.entry.repository === "nvim"));
    for (const result of results) assert.deepEqual(result.matches, []);
  });

  describe("search fuzzy query finds expected repository", () => {
    const cases: [query: string, repository: string][] = [
      ["chrono", "chrono"],
      ["CHRONO", "chrono"],
      ["chro rd", "chrono"],
      ["chrd", "chord.wz"],
      ["memo", "memo.wz"],
    ];
    for (const [query, repository] of cases) {
      test(`${JSON.stringify(query)} -> ${repository}`, () => {
        const results = search(query);

        const matches = results.filter((item) => item.entry.repository === repository);
        assert.equal(matches.length, 1);
        const [result] = matches;
        const matched = result.matches.map((index) => result.path[index]).join("");
        const expected = [...query].filter((character) => !/\s/u.test(character)).join("");
        assert.equal(matched.toLowerCase(), expected.toLowerCase());
        assert.deepEqual(result.matches, [...result.matches].sort((a, b) => a - b));
      });
    }
  });

  test("search contiguous match ranks ahead of scattered match", () => {
    const result = search("chro");

    assert.equal(result[0].entry.repository, "chrono");
  });

  describe("search no matches returns empty results", () => {
    for (const query of ["no-such-file", "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz"]) {
      test(query, () => {
        assert.deepEqual(search(query), []);
      });
    }
  });

  test("search whitespace query returns all entries without highlights", () => {
    const results = search(" \t ");

    assert.equal(results.length, allEntries().length - 1);
    for (const result of results) assert.deepEqual(result.matches, []);
  });

  test("search ignores mixed Unicode whitespace and preserves case-insensitive matches", () => {
    const results = search("Ch\u2009R O");
    const chrono = results.filter((result) => result.path === "chrono/.github/readme.md");

    assert.equal(chrono.length, 1);
    assert.deepEqual(chrono[0].matches, [0, 1, 2, 3]);
    assert.equal(totalCount, allEntries().length - 1);
  });

  test("search start-position penalty ranks earlier equal-gap matches first", () => {
    const results = search("rea");
    const paths = results.slice(0, 2).map((result) => result.path);

    assert.deepEqual(paths, ["nvim/README.md", "strata/README.md"]);
    assert.deepEqual(results.slice(0, 2).map((result) => result.matches), [
      [5, 6, 7],
      [2, 8, 9],
    ]);
  });

  test("search gap penalty ranks closer matches ahead at the same start position", () => {
    const results = search("zz");
    const paths = results.slice(0, 4).map((result) => result.path);

    assert.deepEqual(paths, [
      "wezterm-plugins/memo.wz/.github/readme.md",
      "wezterm-plugins/warp.wz/.github/readme.md",
      "wezterm-plugins/stargaze.wz/.github/readme.md",
      "wezterm-plugins/chord.wz/.github/readme.md",
    ]);
    assert.deepEqual(results.slice(0, 4).map((result) => result.matches), [
      [2, 22],
      [2, 22],
      [2, 22],
      [2, 23],
    ]);
  });

  test("search resolves equal-score and equal-length paths case-insensitively", () => {
    const results = search("zz");
    const chord = results.findIndex((result) => result.path === "wezterm-plugins/chord.wz/.github/readme.md");
    const sigil = results.findIndex((result) => result.path === "wezterm-plugins/sigil.wz/.github/readme.md");

    assert.notEqual(chord, -1);
    assert.notEqual(sigil, -1);
    assert.equal(results[chord].path.length, results[sigil].path.length);
    assert.deepEqual(results[chord].matches, [2, 23]);
    assert.deepEqual(results[sigil].matches, [2, 23]);
    assert.ok(chord < sigil);
  });
});

import { totalCount } from "../../src/lib/file-search.ts";
import { dataModule, importTypeScriptModule } from "../build/helpers/isolated-typescript.mjs";

test("search treats casing-only score and length ties as equal and preserves catalog order", async () => {
  const catalog = dataModule(`
    const entries = [
      { name: "lower", repository: "lower", path: "alpha.md" },
      { name: "upper", repository: "upper", path: "Alpha.md" },
    ];
    export const allEntries = () => entries;
    export const getReadmePath = (entry) => entry.path;
  `);
  const searchModule = await importTypeScriptModule(
    new URL("../../src/lib/file-search.ts", import.meta.url),
    { "./catalog.ts": catalog },
  );
  const results = searchModule.search("a");

  assert.deepEqual(results.map((result: { path: string }) => result.path), ["alpha.md", "Alpha.md"]);
  assert.deepEqual(results.map((result: { matches: number[] }) => result.matches), [[0], [0]]);
  assert.equal(searchModule.totalCount, 2);
});

test("search ranks shorter equal-score paths before lexical order with exact match indices", async () => {
  const catalog = dataModule(`
    const entries = [
      { name: "long", repository: "long", path: "x/a-long-path.md" },
      { name: "short", repository: "short", path: "x/z.md" },
    ];
    export const allEntries = () => entries;
    export const getReadmePath = (entry) => entry.path;
  `);
  const searchModule = await importTypeScriptModule(
    new URL("../../src/lib/file-search.ts", import.meta.url),
    { "./catalog.ts": catalog },
  );
  const results = searchModule.search("x");

  assert.deepEqual(results.map((result: { path: string }) => result.path), [
    "x/z.md", "x/a-long-path.md",
  ]);
  assert.deepEqual(results.map((result: { matches: number[] }) => result.matches), [[0], [0]]);
  assert.deepEqual(results.map((result: { entry: { repository: string } }) => result.entry.repository), [
    "short", "long",
  ]);
  assert.equal(searchModule.totalCount, 2);
});
