import assert from "node:assert/strict";
import test from "node:test";
import { byteLength, copiedLineCount, countLines, splitRawLines, stripBom } from "../../src/lib/format.ts";

test("stripBom removes only one leading BOM", () => {
  assert.equal(stripBom(""), "");
  assert.equal(stripBom("\uFEFFbody"), "body");
  assert.equal(stripBom("\uFEFF\uFEFFbody"), "\uFEFFbody");
  assert.equal(stripBom("a\uFEFFb"), "a\uFEFFb");
});

test("byteLength measures UTF-8 bytes including BOMs and line endings", () => {
  assert.equal(byteLength(""), 0);
  assert.equal(byteLength("abc"), 3);
  assert.equal(byteLength("\uFEFF\u00e9\u{1f600}\r\n"), 11);
});

test("raw, source, and copied lines retain their distinct newline rules", () => {
  const source = "first\r\nsecond\rthird\n\n";
  assert.deepEqual(splitRawLines(source), ["first", "second\rthird", "", ""]);
  assert.equal(countLines(source), 4);
  assert.equal(copiedLineCount(source), 3);
  assert.deepEqual(splitRawLines(""), [""]);
  assert.equal(countLines(""), 1);
  assert.equal(copiedLineCount(""), 1);
});

test("file sizes retain binary units and current two-significant-digit promotion", () => {
  const cases: readonly [number, string][] = [
    [0, "0b"],
    [1, "1b"],
    [1023, "1023b"],
    [1024, "1kb"],
    [1025, "1kb"],
    [1536, "1.5kb"],
    [1024 * 1024 - 1, "1000kb"],
    [1024 * 1024, "1Mb"],
  ];

  for (const [bytes, expected] of cases)
    assert.equal(formatFileSize(bytes), expected, `${bytes} bytes`);
});

test("scroll styles round to three decimals and clamp both boundaries", () => {
  const cases: readonly [number, string][] = [
    [-0.1, "--scroll: 0"],
    [0, "--scroll: 0"],
    [0.12349, "--scroll: 0.123"],
    [1, "--scroll: 1"],
    [1.1, "--scroll: 1"],
  ];

  for (const [fraction, expected] of cases)
    assert.equal(scrollThumbStyle(fraction), expected);
});

test("scroll fractions parse Bot and percentages while clamping invalid and out-of-range values", () => {
  const cases: readonly [string, number][] = [
    ["Bot", 1],
    ["-1%", 0],
    ["0%", 0],
    ["37%", 0.37],
    ["100%", 1],
    ["101%", 1],
    ["All", 0],
    [" 50%", 0],
    ["50.5%", 0],
  ];

  for (const [position, expected] of cases)
    assert.equal(scrollFraction(position), expected, position);
});

test("pad adds leading zeroes to short values without truncating wider values", () => {
  const cases: readonly [number, number, string][] = [
    [0, 0, "0"],
    [0, 3, "000"],
    [7, 2, "07"],
    [12, 2, "12"],
    [123, 2, "123"],
    [-3, 4, "00-3"],
  ];

  for (const [value, width, expected] of cases)
    assert.equal(pad(value, width), expected);
});

test("splitPath preserves the root and final segment while abbreviating only parents", () => {
  const cases: readonly [string, readonly string[], boolean, { head: string; tail: string }][] = [
    ["", [], false, { head: "", tail: "" }],
    ["~", [], false, { head: "", tail: "~" }],
    ["~", ["file.md"], false, { head: "~/", tail: "file.md" }],
    ["~", ["projects", "nested", "file.md"], false, { head: "~/projects/nested/", tail: "file.md" }],
    ["~", ["projects", "nested", "file.md"], true, { head: "~/p/n/", tail: "file.md" }],
  ];

  for (const [root, segments, abbreviate, expected] of cases)
    assert.deepEqual(splitPath(root, segments, abbreviate), expected);

  const folder = find("memo.wz");
  assert.ok(folder);
  assert.deepEqual(statusPaths(rootEntry), {
    full: { head: "", tail: "~" },
    short: { head: "", tail: "~" },
  });
  assert.deepEqual(statusPaths(folder), {
    full: { head: "~/wezterm-plugins/", tail: "memo.wz" },
    short: { head: "~/w/", tail: "memo.wz" },
  });
});

import {
  formatFileSize,
  pad,
  scrollFraction,
  scrollThumbStyle,
  splitPath,
  statusPaths,
} from "../../src/lib/format.ts";
import { find, rootEntry } from "../../src/lib/catalog.ts";
