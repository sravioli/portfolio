import assert from "node:assert/strict";
import test from "node:test";
import { attr, escapeHtml } from "../../src/lib/html.ts";

test("escapeHtml preserves ordinary text and escapes the complete markup intersection", () => {
  assert.equal(escapeHtml(""), "");
  assert.equal(escapeHtml("ordinary text 123"), "ordinary text 123");
  assert.equal(escapeHtml("&<>\"'"), "&amp;&lt;&gt;&quot;&#39;");
  assert.equal(escapeHtml("before &<\"'> after"), "before &amp;&lt;&quot;&#39;&gt; after");
});

test("attr omits absent and false values but preserves true and falsey scalars", () => {
  const cases: readonly [string, unknown, string][] = [
    ["value", null, ""],
    ["value", undefined, ""],
    ["value", false, ""],
    ["disabled", true, " disabled"],
    ["value", 0, ' value="0"'],
    ["value", "", ' value=""'],
    ["value", "ready", ' value="ready"'],
    ["value", '&<>"\'', ' value="&amp;&lt;&gt;&quot;&#39;"'],
  ];

  for (const [name, value, expected] of cases)
    assert.equal(attr(name, value as string | number | boolean | null | undefined), expected);
});
