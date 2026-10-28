// Deliberately finite DOM, not a browser emulator. Unsupported markup/selectors fail loudly.
// Nodes are real mutable trees; no production algorithm or expected HTML is substituted.
export class TreeNode extends EventTarget {
  constructor(nodeType, ownerDocument) {
    super();
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.childNodes = [];
    this.nodeValue = null;
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get nextSibling() {
    return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null;
  }
  get parentElement() { return this.parentNode instanceof TreeElement ? this.parentNode : null; }
  get isConnected() {
    return this.nodeType === 9 || (this.parentNode?.isConnected ?? false);
  }
  get textContent() {
    return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((n) => n.textContent).join("");
  }
  set textContent(value) {
    if (this.nodeType === 3) { this.nodeValue = String(value); return; }
    for (const child of [...this.childNodes]) child.remove();
    if (value !== "") this.appendChild(this.ownerDocument.createTextNode(String(value)));
  }
  append(...nodes) {
    for (const node of nodes)
      this.appendChild(typeof node === "string" ? this.ownerDocument.createTextNode(node) : node);
  }
  appendChild(node) { return this.insertBefore(node, null); }
  insertBefore(node, reference) {
    if (reference !== null && reference.parentNode !== this) throw new Error("Invalid reference");
    if (node === reference) return node;
    if (node.nodeType === 11) {
      for (const child of [...node.childNodes]) this.insertBefore(child, reference);
      return node;
    }
    node.remove();
    const index = reference === null ? this.childNodes.length : this.childNodes.indexOf(reference);
    this.childNodes.splice(index, 0, node);
    node.parentNode = this;
    return node;
  }
  remove() {
    if (!this.parentNode) return;
    this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
  }
  replaceWith(node) {
    const parent = this.parentNode;
    if (!parent || node === this) return;
    parent.insertBefore(node, this);
    this.remove();
  }
  normalize() {
    for (const child of [...this.childNodes]) child.normalize();
    let previous = null;
    for (const child of [...this.childNodes]) {
      if (child.nodeType === 3 && child.nodeValue === "") child.remove();
      else if (child.nodeType === 3 && previous?.nodeType === 3) {
        previous.nodeValue += child.nodeValue;
        child.remove();
      } else previous = child;
    }
  }
}

function matches(element, selector) {
  return selector.split(",").some((part) => {
    const simple = part.trim();
    const parsed = /^(?:([a-z][a-z0-9-]*))?(?:#([\w-]+)|\.([\w-]+))?(?:\[([\w-]+)\])?$/.exec(simple);
    if (!parsed || !parsed.slice(1).some(Boolean))
      throw new Error(`Unsupported selector: ${selector}`);
    const [, tag, id, className, attribute] = parsed;
    return (!tag || element.tagName === tag.toUpperCase())
      && (!id || element.id === id)
      && (!className || element.classList.contains(className))
      && (!attribute || element.hasAttribute(attribute));
  });
}

export class TreeElement extends TreeNode {
  constructor(tag, document) {
    super(1, document);
    this.tagName = tag.toUpperCase();
    this.attributeMap = new Map();
    this.hidden = false;
    this.scrollCalls = [];
    this.classList = {
      contains: (name) => this.className.split(/\s+/).includes(name),
      add: (name) => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), name])].join(" "); },
      remove: (name) => { this.className = this.className.split(/\s+/).filter((n) => n && n !== name).join(" "); },
      toggle: (name, force) => {
        const enabled = force ?? !this.classList.contains(name);
        this.classList[enabled ? "add" : "remove"](name);
        return enabled;
      },
    };
  }
  get attributes() { return [...this.attributeMap].map(([name, value]) => ({ name, value })); }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get id() { return this.getAttribute("id") ?? ""; }
  set id(value) { this.setAttribute("id", value); }
  get className() { return this.getAttribute("class") ?? ""; }
  set className(value) { this.setAttribute("class", value); }
  getAttribute(name) { return this.attributeMap.get(name) ?? null; }
  hasAttribute(name) { return this.attributeMap.has(name); }
  setAttribute(name, value) { this.attributeMap.set(name, String(value)); }
  removeAttribute(name) { this.attributeMap.delete(name); }
  querySelectorAll(selector) {
    matches(this, selector); // Validate even when this subtree has no descendants.
    const found = [];
    const visit = (node) => {
      for (const child of node.childNodes) {
        if (child instanceof TreeElement && matches(child, selector)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector) {
    for (let node = this; node; node = node.parentElement)
      if (matches(node, selector)) return node;
    return null;
  }
  focus(options) {
    if (this.isConnected) {
      this.ownerDocument.activeElement = this;
      this.ownerDocument.focusCalls.push({ element: this, options });
    }
  }
  scrollIntoView(options) { this.scrollCalls.push(options); }
}

class TreeImage extends TreeElement {
  constructor(document) {
    super("img", document);
    this.src = "";
    this.currentSrc = "";
    this.alt = "";
  }
}

const tags = new Set("article div span p b em i strong section button details summary script style mark img br".split(" "));
const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
function decode(text) {
  return text.replace(/&([^;\s]+);/g, (_, name) => {
    if (!(name in entities)) throw new Error(`Unsupported entity: ${name}`);
    return entities[name];
  });
}

function parse(document, html) {
  const fragment = document.createDocumentFragment();
  const stack = [fragment];
  const token = /<\/?[a-z][^<>]*>|[^<>]+/gy;
  let offset = 0;
  while (offset < html.length) {
    token.lastIndex = offset;
    const match = token.exec(html);
    if (!match) throw new Error(`Unsupported markup at ${offset}`);
    const value = match[0];
    offset = token.lastIndex;
    if (!value.startsWith("<")) {
      stack.at(-1).append(document.createTextNode(decode(value)));
      continue;
    }
    const close = /^<\/([a-z]+)>$/.exec(value);
    if (close) {
      if (stack.length === 1 || stack.at(-1).tagName !== close[1].toUpperCase())
        throw new Error(`Unbalanced closing tag: ${value}`);
      stack.pop();
      continue;
    }
    const open = /^<([a-z]+)((?:\s+[\w-]+(?:="[^"]*"|='[^']*')?)*)\s*>$/.exec(value);
    if (!open || !tags.has(open[1])) throw new Error(`Unsupported tag or attributes: ${value}`);
    const element = document.createElement(open[1]);
    for (const attribute of open[2].matchAll(/\s+([\w-]+)(?:="([^"]*)"|='([^']*)')?/g))
      element.setAttribute(attribute[1], decode(attribute[2] ?? attribute[3] ?? ""));
    stack.at(-1).append(element);
    if (!["img", "br"].includes(open[1])) stack.push(element);
  }
  if (stack.length !== 1) throw new Error("Unclosed markup");
  return fragment;
}

export function createTreeDomFixture(t) {
  const document = new TreeNode(9, null);
  document.ownerDocument = document;
  document.focusCalls = [];
  document.createTextNode = (text) => {
    const node = new TreeNode(3, document);
    node.nodeValue = String(text);
    return node;
  };
  document.createDocumentFragment = () => new TreeNode(11, document);
  document.createElement = (tag) => {
    if (tag === "template") {
      const template = new TreeElement(tag, document);
      template.content = document.createDocumentFragment();
      Object.defineProperty(template, "innerHTML", {
        set(html) { template.content = parse(document, html); },
      });
      return template;
    }
    return tag === "img" ? new TreeImage(document) : new TreeElement(tag, document);
  };
  document.body = document.createElement("body");
  document.append(document.body);
  document.activeElement = document.body;
  document.querySelectorAll = (selector) => document.body.querySelectorAll(selector);
  document.querySelector = (selector) => document.body.querySelector(selector);
  document.createTreeWalker = (root, show) => {
    if (show !== 4) throw new Error(`Unsupported tree walker filter: ${show}`);
    const nodes = [];
    const visit = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) nodes.push(child);
        visit(child);
      }
    };
    visit(root);
    let index = 0;
    return { currentNode: root, nextNode() { return (this.currentNode = nodes[index++] ?? null); } };
  };
  const globals = { document, Node: TreeNode, Element: TreeElement, HTMLElement: TreeElement,
    HTMLImageElement: TreeImage, NodeFilter: { SHOW_TEXT: 4 } };
  const previous = new Map(Object.keys(globals).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  const restore = () => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  };
  t.after(restore);
  function mount(html, parent = document.body) {
    const content = parse(document, html);
    const nodes = [...content.childNodes];
    parent.append(content);
    return nodes;
  }
  return { document, body: document.body, mount, restore };
}
