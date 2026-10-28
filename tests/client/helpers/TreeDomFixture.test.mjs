import assert from "node:assert/strict";
import test from "node:test";
import { createTreeDomFixture } from "./tree-dom-fixture.mjs";

test("tree fixture moves fragments and inserts replaces and removes nodes with stable identity", (t) => {
  const { document, body, mount } = createTreeDomFixture(t);
  const [parent] = mount("<div><b>A</b><i>C</i></div>");
  const [a, c] = parent.children;
  const b = document.createElement("span");
  b.textContent = "B";
  parent.insertBefore(b, c);
  assert.deepEqual(parent.children, [a, b, c]);
  assert.equal(a.nextSibling, b);
  const fragment = document.createDocumentFragment();
  fragment.append(a, c);
  assert.deepEqual(parent.children, [b]);
  body.append(fragment);
  assert.equal(fragment.firstChild, null);
  assert.deepEqual(body.children, [parent, a, c]);
  assert.equal(a.parentElement, body);
  b.replaceWith(c);
  assert.deepEqual(parent.children, [c]);
  assert.equal(b.parentNode, null);
  assert.equal(b.isConnected, false);
  assert.equal(c.isConnected, true);
  c.remove();
  assert.equal(parent.firstChild, null);
  assert.equal(c.isConnected, false);
});

test("tree fixture parses text attributes and template content instead of canned trees", (t) => {
  const { document, body } = createTreeDomFixture(t);
  const template = document.createElement("template");
  template.innerHTML = '<p id="one" class="a b" title="A &amp; B">Hi &lt;x&gt;<b data-x=\'q\'>!</b></p>';
  assert.equal(template.children.length, 0);
  const p = template.content.firstChild;
  assert.equal(p.isConnected, false);
  body.append(template.content);
  assert.equal(p.isConnected, true);
  assert.equal(p.textContent, "Hi <x>!");
  assert.equal(p.getAttribute("title"), "A & B");
  assert.equal(p.children[0].getAttribute("data-x"), "q");
  assert.deepEqual(p.attributes.map(({ name }) => name), ["id", "class", "title"]);
  p.classList.toggle("a", false);
  p.classList.add("c");
  assert.equal(p.className, "b c");
  assert.equal(body.querySelector("#one"), p);
  assert.equal(body.querySelector("b"), p.children[0]);
  p.removeAttribute("title");
  assert.equal(p.hasAttribute("title"), false);
});

test("tree fixture walks text and closest selectors distinguish excluded ancestors", (t) => {
  const { document, mount } = createTreeDomFixture(t);
  const [root] = mount('<article>one<script>two</script><style>three</style><mark class="readme-search-match">four</mark><span>five</span></article>');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const eligible = [], excluded = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    (node.parentElement.closest("script, style, mark.readme-search-match") ? excluded : eligible).push(node.textContent);
  }
  assert.deepEqual(eligible, ["one", "five"]);
  assert.deepEqual(excluded, ["two", "three", "four"]);
  assert.equal(root.querySelectorAll("mark.readme-search-match").length, 1);
});

test("tree fixture normalizes adjacent text recursively without crossing element boundaries", (t) => {
  const { document, mount } = createTreeDomFixture(t);
  const [root] = mount("<p>A<span>B</span>C</p>");
  const first = root.firstChild, span = root.children[0];
  root.insertBefore(document.createTextNode("a"), span);
  root.insertBefore(document.createTextNode(""), span);
  span.append(document.createTextNode("b"));
  root.normalize();
  assert.equal(root.textContent, "AaBbC");
  assert.equal(root.childNodes.length, 3);
  assert.equal(root.firstChild, first);
  assert.equal(span.childNodes.length, 1);
  assert.equal(first.nodeValue, "Aa");
});

test("tree fixture tracks connected focus and disposes native event listeners", (t) => {
  const { document, mount } = createTreeDomFixture(t);
  const [button] = mount("<button>Go</button>");
  let calls = 0;
  const listener = () => calls++;
  button.addEventListener("click", listener);
  button.focus({ preventScroll: true });
  assert.equal(document.activeElement, button);
  assert.deepEqual(document.focusCalls[0], { element: button, options: { preventScroll: true } });
  button.dispatchEvent(new Event("click"));
  button.removeEventListener("click", listener);
  button.dispatchEvent(new Event("click"));
  assert.equal(calls, 1);
  button.remove();
  document.body.focus();
  button.focus();
  assert.equal(document.activeElement, document.body);
});

test("tree fixture rejects unsupported grammar and restores global descriptors", (t) => {
  const before = Object.getOwnPropertyDescriptor(globalThis, "document");
  const { mount, body, restore } = createTreeDomFixture(t);
  for (const html of ["<unknown>x</unknown>", "<p><b>x</p>", "<p>x", "<p title=unquoted>x</p>", "<!-- comment -->", "<p>&copy;</p>"])
    assert.throws(() => mount(html), /Unsupported|Unbalanced|Unclosed/);
  assert.throws(() => body.querySelector("div span"), /Unsupported selector/);
  restore();
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, "document"), before);
});
