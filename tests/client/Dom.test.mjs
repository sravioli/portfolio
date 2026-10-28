import assert from "node:assert/strict";
import test from "node:test";
import { createTreeDomFixture } from "./helpers/tree-dom-fixture.mjs";
import { morph, Region } from "../../src/client/dom.ts";

test("morph appends a singleton to empty children and removes it back to empty", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount("<section></section>");
  morph(root, "<p>first</p>");
  const child = root.firstChild;
  assert.equal(child.tagName, "P");
  assert.equal(child.textContent, "first");
  assert.equal(child.parentNode, root);
  morph(root, "");
  assert.equal(root.firstChild, null);
  assert.equal(child.isConnected, false);
});

test("morph handles interior sibling insertion and removal with positional compatible identity", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount("<section><p>A</p><p>C</p></section>");
  const [a, second] = root.children;
  morph(root, "<p>A</p><p>B</p><p>C</p>");
  const third = root.children[2];
  assert.deepEqual(root.children.map((n) => n.textContent), ["A", "B", "C"]);
  assert.equal(root.children[0], a);
  assert.equal(root.children[1], second);
  morph(root, "<p>A</p><p>C</p>");
  assert.deepEqual(root.children, [a, second]);
  assert.equal(second.textContent, "C");
  assert.equal(third.isConnected, false);
});

test("morph replaces incompatible text and tags but edits compatible text nodes in place", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount("<section>old</section>");
  const text = root.firstChild;
  morph(root, "new");
  assert.equal(root.firstChild, text);
  assert.equal(text.nodeValue, "new");
  morph(root, "<b>bold</b>");
  const bold = root.firstChild;
  assert.equal(bold.tagName, "B");
  assert.equal(text.isConnected, false);
  morph(root, "<i>italic</i>");
  assert.equal(root.firstChild.tagName, "I");
  assert.notEqual(root.firstChild, bold);
  assert.equal(bold.isConnected, false);
  morph(root, "plain");
  assert.equal(root.firstChild.nodeType, 3);
  assert.equal(root.textContent, "plain");
});

test("morph retains focused listener-bearing elements while patching text and ordinary attributes", (t) => {
  const { document, mount } = createTreeDomFixture(t);
  const [root] = mount('<section><button title="old" data-obsolete="remove">old</button></section>');
  const button = root.firstChild, text = button.firstChild;
  let clicks = 0;
  button.addEventListener("click", () => clicks++);
  button.focus();
  const html = '<button title="new" aria-label="Go">new</button>';
  morph(root, html);
  morph(root, html);
  assert.equal(root.firstChild, button);
  assert.equal(button.firstChild, text);
  assert.equal(text.nodeValue, "new");
  assert.equal(document.activeElement, button);
  assert.equal(button.getAttribute("title"), "new");
  assert.equal(button.getAttribute("aria-label"), "Go");
  assert.equal(button.hasAttribute("data-obsolete"), false);
  button.dispatchEvent(new Event("click"));
  assert.equal(clicks, 1);
});

test("morph preserves omitted browser-owned attributes but accepts explicit incoming values", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount('<section><details open data-pick-label="live" title="old"><summary>A</summary></details></section>');
  const details = root.firstChild;
  morph(root, "<details><summary>B</summary></details>");
  assert.equal(root.firstChild, details);
  assert.equal(details.getAttribute("open"), "");
  assert.equal(details.getAttribute("data-pick-label"), "live");
  assert.equal(details.hasAttribute("title"), false);
  assert.equal(details.textContent, "B");
  morph(root, '<details open="incoming" data-pick-label="new"><summary>C</summary></details>');
  assert.equal(details.getAttribute("open"), "incoming");
  assert.equal(details.getAttribute("data-pick-label"), "new");
});

test("morph leaves search-position attributes and child identities owned while updating ordinary siblings", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount('<section><span id="search-position"><b>initial</b></span><p>old</p></section>');
  const [owned, sibling] = root.children;
  const child = owned.firstChild;
  child.textContent = "live 2/4";
  owned.setAttribute("data-live", "yes");
  morph(root, '<span id="search-position" title="incoming"><i>reset</i></span><p>new</p>');
  assert.deepEqual(root.children, [owned, sibling]);
  assert.equal(owned.firstChild, child);
  assert.equal(child.textContent, "live 2/4");
  assert.equal(owned.getAttribute("data-live"), "yes");
  assert.equal(owned.hasAttribute("title"), false);
  assert.equal(sibling.textContent, "new");
});

test("Region first renders even empty markup and skips equal markup after external mutation", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [root] = mount("<section><p>stale</p></section>");
  const region = new Region(root);
  assert.equal(region.element, root);
  region.update("");
  assert.equal(root.firstChild, null);
  region.update("<p>rendered</p>");
  const p = root.firstChild;
  p.textContent = "external";
  region.update("<p>rendered</p>");
  assert.equal(root.firstChild, p);
  assert.equal(root.textContent, "external");
  region.update("<p>changed</p>");
  assert.equal(root.firstChild, p);
  assert.equal(root.textContent, "changed");
});

test("Region caches are independent across targets with the same rendered markup", (t) => {
  const { mount } = createTreeDomFixture(t);
  const [left, right] = mount("<section></section><section></section>");
  const a = new Region(left), b = new Region(right);
  a.update("<p>shared</p>");
  b.update("<p>shared</p>");
  assert.equal(left.textContent, "shared");
  assert.equal(right.textContent, "shared");
  assert.notEqual(left.firstChild, right.firstChild);
  left.firstChild.textContent = "external";
  b.update("<p>right</p>");
  a.update("<p>shared</p>");
  assert.equal(left.textContent, "external");
  assert.equal(right.textContent, "right");
});
