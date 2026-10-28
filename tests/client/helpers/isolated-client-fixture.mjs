// Small, explicit event/element fixture for controller tests. It intentionally
// models only listener registration, attributes, focus, and queried shell parts.
export class FakeEventTarget {
  constructor() {
    this.listeners = new Map();
  }

  addEventListener(type, listener, options = false) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push({ listener, capture: options === true || options?.capture === true });
    this.listeners.set(type, listeners);
  }

  removeEventListener(type, listener) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item.listener !== listener),
    );
  }

  dispatch(type, properties = {}) {
    const event = {
      type,
      target: this,
      currentTarget: this,
      defaultPrevented: false,
      propagationStopped: false,
      immediatePropagationStopped: false,
      preventDefault() { this.defaultPrevented = true; },
      stopPropagation() { this.propagationStopped = true; },
      stopImmediatePropagation() {
        this.immediatePropagationStopped = true;
        this.propagationStopped = true;
      },
      ...properties,
    };
    const snapshot = [...(this.listeners.get(type) ?? [])];
    for (const item of snapshot) {
      if (!(this.listeners.get(type) ?? []).includes(item)) continue;
      const { listener } = item;
      listener.call(this, event);
      if (event.immediatePropagationStopped) break;
    }
    return event;
  }
}

export class FakeElement extends FakeEventTarget {
  constructor(tagName = "div") {
    super();
    this.tagName = tagName.toUpperCase();
    this.dataset = {};
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.isConnected = true;
    this.hidden = false;
    this.open = false;
    this.value = "";
    this.textContent = "";
    this.innerHTML = "";
    this.scrollTop = 0;
    this.style = {
      properties: new Map(),
      setProperty: (name, value) => this.style.properties.set(name, value),
    };
    this.classNames = new Set();
    this.classList = {
      add: (name) => this.classNames.add(name),
      remove: (name) => this.classNames.delete(name),
      contains: (name) => this.classNames.has(name),
      toggle: (name, force) => {
        const enabled = force ?? !this.classNames.has(name);
        if (enabled) this.classNames.add(name);
        else this.classNames.delete(name);
        return enabled;
      },
    };
    this.scrollCalls = [];
    this.focusCalls = [];
    this.closestResults = new Map();
  }

  set className(value) {
    this.classNames = new Set(String(value).split(/\s+/).filter(Boolean));
  }
  get className() { return [...this.classNames].join(" "); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  append(...children) {
    for (const child of children) {
      child.parentNode = this;
      this.children.push(child);
    }
  }
  remove() {
    this.isConnected = false;
    this.parentNode?.children.splice(this.parentNode.children.indexOf(this), 1);
    this.parentNode = null;
  }
  contains(target) {
    for (let node = target; node; node = node.parentNode)
      if (node === this) return true;
    return false;
  }
  closest(selector) { return this.closestResults.get(selector) ?? null; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  focus(options) {
    if (!this.isConnected) return;
    this.ownerDocument.activeElement = this;
    this.focusCalls.push(options);
  }
  scrollIntoView(options) { this.scrollCalls.push(options); }
  getBoundingClientRect() {
    return { top: 0, bottom: 20, left: 0, right: 100, width: 100, height: 20 };
  }
}

export function installGlobals(t, {
  document, window, location, history, fetch, requestIdleCallback,
} = {}) {
  const keys = [
    "document", "window", "location", "history", "Node", "Element",
    "HTMLElement", "HTMLInputElement", "HTMLFormElement", "HTMLDialogElement",
    "HTMLAnchorElement", "HTMLButtonElement", "PopStateEvent",
    "fetch", "requestIdleCallback",
  ];
  const previous = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, {
    document,
    window,
    location,
    history,
    fetch,
    requestIdleCallback,
    Node: FakeElement,
    Element: FakeElement,
    HTMLElement: FakeElement,
    HTMLInputElement: FakeElement,
    HTMLFormElement: FakeElement,
    HTMLDialogElement: FakeElement,
    HTMLAnchorElement: FakeElement,
    HTMLButtonElement: FakeElement,
  });
  t.after(() => {
    for (const key of keys) {
      const descriptor = previous.get(key);
      if (descriptor === undefined) delete globalThis[key];
      else Object.defineProperty(globalThis, key, descriptor);
    }
  });
}

export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, fail) => {
    resolve = accept;
    reject = fail;
  });
  return { promise, resolve, reject };
}

export async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
}

export function createAppShell() {
  const nodes = new Map();
  const make = (selector, tag = "div") => {
    const element = new FakeElement(tag);
    nodes.set(selector, element);
    return element;
  };
  const shell = make(".portfolio-shell");
  const entryList = make(".entry-list", "ul");
  const preview = make(".preview-scroll");
  const commandForm = make(".command-line", "form");
  const helpPane = make(".help-pane");
  const helpScroll = make(".help-scroll");
  const helpBar = make(".help-bar");
  const outlineDialog = make(".outline-dialog", "dialog");
  const commandInput = make("#command-input", "input");
  const previewArticle = new FakeElement("article");
  previewArticle.className = "readme-content";
  preview.querySelector = (selector) => selector === ".readme-content" ? previewArticle : null;
  const helpArticle = new FakeElement("article");
  helpArticle.className = "help-content";
  helpScroll.querySelector = (selector) => selector === ".help-content" ? helpArticle : null;
  helpPane.querySelector = (selector) =>
    selector === ".help-bar" ? helpBar : selector === ".help-scroll" ? helpScroll : null;
  const shellChildren = [
    [".tabline", "nav"], [".entry-list", "ul"], [".breadcrumb", "div"],
    [".open-error", "div"], [".preview-scroll", "main"], [".statusline", "footer"],
    [".command-line", "form"], [".help-pane", "aside"], [".document-actions", "div"],
  ];
  for (const [selector, tag] of shellChildren) if (!nodes.has(selector)) make(selector, tag);
  shell.querySelector = (selector) => nodes.get(selector) ?? null;
  commandForm.querySelector = (selector) => selector === "#command-input" ? commandInput : null;
  const document = new FakeEventTarget();
  document.activeElement = new FakeElement("body");
  document.activeElement.ownerDocument = document;
  document.body = new FakeElement("body");
  document.body.ownerDocument = document;
  for (const node of nodes.values()) node.ownerDocument = document;
  previewArticle.ownerDocument = document;
  helpArticle.ownerDocument = document;
  document.title = "";
  document.querySelector = (selector) => {
    if (selector === "#portfolio-data") {
      const data = new FakeElement("script");
      data.textContent = JSON.stringify({ readme: [120, 8], chrono: [240, 16], wezterm: [300, 22] });
      return data;
    }
    if (selector === "#help-tags") {
      const tags = new FakeElement("script");
      tags.textContent = JSON.stringify({
        "help.txt": "help",
        "clipboard.txt": "clipboard",
        "help-topics": "help",
        index: "help",
        clipboard: "clipboard",
      });
      return tags;
    }
    return nodes.get(selector) ?? null;
  };
  document.getElementById = (id) => nodes.get(`#${id}`) ?? null;
  document.querySelectorAll = () => [];
  document.createElement = (tag) => {
    const element = new FakeElement(tag);
    element.ownerDocument = document;
    return element;
  };
  shell.ownerDocument = document;
  document.querySelector(".portfolio-shell");
  const window = new FakeEventTarget();
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.setTimeout = globalThis.setTimeout.bind(globalThis);
  window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
  const location = { pathname: "/", hash: "", href: "https://portfolio.test/", reloadCalls: 0, reload() { this.reloadCalls++; } };
  const historyCalls = [];
  const history = {
    pushState(_state, _title, url) { historyCalls.push(["push", url]); location.pathname = new URL(url, location.href).pathname; },
    replaceState(_state, _title, url) { historyCalls.push(["replace", url]); location.pathname = new URL(url, location.href).pathname; },
  };
  return {
    document, window, location, history, historyCalls, nodes, shell, entryList,
    preview, previewArticle, status: nodes.get(".statusline"), helpPane, helpScroll,
    commandForm, commandInput, outlineDialog,
  };
}
