import assert from "node:assert/strict";
import test from "node:test";
import { createTreeDomFixture } from "../client/helpers/tree-dom-fixture.mjs";
import { createSearch, search, move, activeMatch, hideHighlights, clear } from "../../src/nvim/readme-search.js";

function fixture(t, html = "Aa aA") {
  const dom = createTreeDomFixture(t);
  const [root, indicator] = dom.mount(`<article id="readme">${html}</article><span id="position"></span>`);
  const engine = createSearch("#readme", "#position");
  return { ...dom, root, indicator, engine };
}
const marks = (root) => root.querySelectorAll("mark.readme-search-match");

test("README search starts empty and handles missing roots empty queries and no matches", (t) => {
  const { root, indicator, engine } = fixture(t);
  assert.deepEqual(engine.position(), { index: 0, count: 0 });
  assert.equal(engine.activeMatch(), null);
  assert.equal(engine.move(1), -1);
  for (const query of ["", "not present"]) {
    assert.equal(engine.search(query), 0);
    assert.deepEqual(engine.position(), { index: 0, count: 0 });
    assert.equal(engine.activeMatch(), null);
    assert.equal(engine.move(-1), -1);
    assert.equal(indicator.textContent, "");
    assert.equal(indicator.hidden, true);
    assert.equal(root.textContent, "Aa aA");
    assert.equal(marks(root).length, 0);
  }
  const missing = createSearch("#absent", "#position");
  assert.equal(missing.search("aa"), 0);
  missing.hideHighlights();
  missing.clear();
  assert.deepEqual(missing.position(), { index: 0, count: 0 });
  assert.equal(missing.activeMatch(), null);
});

test("README search highlights original-case literal repeated matches and activates only the first", (t) => {
  const { root, indicator, engine } = fixture(t);
  assert.equal(engine.search("aa"), 2);
  const found = marks(root);
  assert.deepEqual(found.map((n) => n.textContent), ["Aa", "aA"]);
  assert.deepEqual(found.map((n) => n.classList.contains("active")), [true, false]);
  assert.equal(engine.activeMatch(), found[0]);
  assert.deepEqual(engine.position(), { index: 1, count: 2 });
  assert.equal(root.textContent, "Aa aA");
  assert.equal(indicator.textContent, "aa 1/2");
  assert.equal(indicator.hidden, false);
  assert.deepEqual(found[0].scrollCalls, [{ block: "center", inline: "nearest" }]);
  assert.deepEqual(found[1].scrollCalls, []);
});

test("README search treats metacharacters literally and chooses nonoverlapping matches", (t) => {
  const { root, engine, indicator } = fixture(t, "a.b aaa");
  assert.equal(engine.search("."), 1);
  assert.deepEqual(marks(root).map((n) => n.textContent), ["."]);
  assert.equal(engine.move(1, 4), 0);
  assert.equal(engine.move(-1), 0);
  assert.deepEqual(engine.position(), { index: 1, count: 1 });
  assert.equal(indicator.textContent, ". 1/1");
  assert.equal(engine.search("aa"), 1);
  const [match] = marks(root);
  assert.equal(match.textContent, "aa");
  assert.equal(match.nextSibling.textContent, "a");
  assert.equal(root.textContent, "a.b aaa");
});

test("README search does not combine adjacent or element-separated text nodes", (t) => {
  const { document, root, engine } = fixture(t, "");
  const a = document.createTextNode("a");
  const b = document.createTextNode("b");
  root.append(a, b); // clear() has no previous root, so these remain distinct.
  assert.equal(engine.search("ab"), 0);
  assert.deepEqual(root.childNodes, [a, b]);
  engine.clear(); // normalize() now merges those adjacent text nodes.
  assert.equal(root.childNodes.length, 1);
  assert.equal(engine.search("ab"), 1);
  engine.clear();
  root.textContent = "";
  const span = document.createElement("span");
  span.textContent = "b";
  root.append("a", span);
  assert.equal(engine.search("ab"), 0);
  assert.equal(root.textContent, "ab");
  assert.equal(root.children[0], span);
  assert.equal(marks(root).length, 0);
});

test("README search skips script style and existing search marks while retaining mixed sibling order", (t) => {
  const { root, engine } = fixture(t,
    'aa<script>aa</script><style>aa</style><mark class="readme-search-match">aa</mark><span>Aa</span> tail');
  const [script, style, existing, span] = root.children;
  const protectedText = [script, style, existing].map((n) => n.firstChild);
  assert.equal(engine.search("aa"), 2);
  const found = marks(root);
  assert.deepEqual(root.children.map((n) => n.tagName), ["MARK", "SCRIPT", "STYLE", "MARK", "SPAN"]);
  assert.deepEqual([script, style, existing].map((n) => n.firstChild), protectedText);
  assert.equal(root.children[3], existing);
  assert.equal(existing.classList.contains("active"), false);
  assert.equal(found.length, 3); // Existing marks are excluded from this engine's match count.
  assert.equal(engine.activeMatch(), found[0]);
  assert.equal(span.firstChild.textContent, "Aa");
  assert.equal(root.textContent, "aaaaaaaaAa tail");
  assert.equal(root.childNodes.at(-1).textContent, " tail");
});

test("README search moves by counts wraps both ways and keeps active class position and indicator aligned", (t) => {
  const { root, indicator, engine } = fixture(t, "one ONE One");
  assert.equal(engine.search("one"), 3);
  const found = marks(root);
  for (const [direction, count, expected] of [[1, 2, 2], [1, 1, 0], [-1, 1, 2], [-1, 2, 0], [1, 1, 1]]) {
    assert.equal(engine.move(direction, count), expected);
    assert.equal(engine.activeMatch(), found[expected]);
    assert.deepEqual(found.map((n) => n.classList.contains("active")), found.map((_, i) => i === expected));
    assert.deepEqual(engine.position(), { index: expected + 1, count: 3 });
    assert.equal(indicator.textContent, `one ${expected + 1}/3`);
    assert.equal(indicator.hidden, false);
    assert.deepEqual(found[expected].scrollCalls.at(-1), { block: "center", inline: "nearest" });
  }
});

test("README search hides without losing matches and movement reveals before clear restores normalized text", (t) => {
  const { root, indicator, engine } = fixture(t, "pre Aa aa post");
  assert.equal(engine.search("aa"), 2);
  const found = marks(root);
  engine.hideHighlights();
  engine.hideHighlights();
  assert.equal(root.classList.contains("readme-search-hidden"), true);
  assert.equal(indicator.hidden, true);
  assert.equal(indicator.textContent, "aa 1/2");
  assert.equal(engine.activeMatch(), found[0]);
  assert.deepEqual(marks(root), found);
  assert.deepEqual(engine.position(), { index: 1, count: 2 });
  assert.equal(engine.move(1), 1);
  assert.equal(root.classList.contains("readme-search-hidden"), false);
  assert.equal(indicator.hidden, false);
  assert.equal(engine.activeMatch(), found[1]);
  assert.equal(indicator.textContent, "aa 2/2");
  engine.hideHighlights();
  engine.clear();
  assert.equal(root.textContent, "pre Aa aa post");
  assert.equal(root.childNodes.length, 1);
  assert.equal(root.firstChild.nodeType, 3);
  assert.ok(found.every((n) => !n.isConnected));
  assert.equal(root.classList.contains("readme-search-hidden"), false);
  assert.equal(engine.activeMatch(), null);
  assert.deepEqual(engine.position(), { index: 0, count: 0 });
  assert.equal(indicator.textContent, "");
  assert.equal(indicator.hidden, true);
  engine.clear();
  assert.equal(engine.search("post"), 1);
  assert.deepEqual(marks(root).map((n) => n.textContent), ["post"]);
  assert.equal(engine.search("aa"), 2);
  assert.deepEqual(marks(root).map((n) => n.textContent), ["Aa", "aa"]);
});

test("README search factories keep independent roots indicators and active positions", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [left, a, right, b] = mount('<article id="left">x x</article><span id="a"></span><article id="right">y y y</article><span id="b"></span>');
  const first = createSearch("#left", "#a"), second = createSearch("#right", "#b");
  assert.equal(first.search("x"), 2);
  assert.equal(second.search("y"), 3);
  const rightMarks = marks(right);
  first.move(1);
  second.move(1, 2);
  first.hideHighlights();
  assert.equal(a.hidden, true);
  assert.equal(b.hidden, false);
  assert.equal(b.textContent, "y 3/3");
  first.clear();
  assert.equal(left.textContent, "x x");
  assert.equal(marks(left).length, 0);
  assert.deepEqual(first.position(), { index: 0, count: 0 });
  assert.deepEqual(second.position(), { index: 3, count: 3 });
  assert.equal(second.activeMatch(), rightMarks[2]);
  assert.deepEqual(marks(right), rightMarks);
  second.clear();
  assert.equal(right.textContent, "y y y");
});

for (const className of ["readme-content", "raw-readme"]) {
  test(`README singleton forwards search movement hiding and clear to .${className} only`, (t) => {
    t.after(clear);
    const { mount } = createTreeDomFixture(t);
    const [root, indicator, independent] = mount(`<article class="${className}">z Z</article><span id="search-position"></span><article id="other">q q q</article>`);
    const factory = createSearch("#other"); // Indicator is deliberately optional.
    assert.equal(factory.search("q"), 3);
    const otherMatch = factory.activeMatch();
    assert.equal(search("z"), 2);
    const found = marks(root);
    assert.equal(activeMatch(), found[0]);
    assert.equal(indicator.textContent, "z 1/2");
    assert.equal(move(-1), 1);
    assert.equal(activeMatch(), found[1]);
    hideHighlights();
    assert.equal(indicator.hidden, true);
    assert.equal(root.classList.contains("readme-search-hidden"), true);
    assert.equal(move(1), 0);
    assert.equal(indicator.hidden, false);
    clear();
    assert.equal(root.textContent, "z Z");
    assert.equal(marks(root).length, 0);
    assert.equal(activeMatch(), null);
    assert.equal(move(1), -1);
    assert.equal(indicator.textContent, "");
    assert.equal(factory.activeMatch(), otherMatch);
    assert.deepEqual(factory.position(), { index: 1, count: 3 });
    assert.equal(marks(independent).length, 3);
    factory.clear();
  });
}
