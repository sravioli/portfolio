import assert from "node:assert/strict";
import test from "node:test";
import { dataModule, importTypeScriptModule } from "../build/helpers/isolated-typescript.mjs";
import {
  FakeElement,
  deferred,
  flushMicrotasks,
  createAppShell,
  installGlobals,
} from "./helpers/isolated-client-fixture.mjs";

const appUrl = new URL("../../src/client/app.ts", import.meta.url);
let nextHarness = 0;

function moduleFor(source) {
  return dataModule(`${source}\n// app test harness ${nextHarness++}`);
}

async function createApp(t, { pathname = "/", html = "SSR preview" } = {}) {
  const shell = createAppShell();
  shell.location.pathname = pathname;
  shell.location.href = `https://portfolio.test${pathname}`;
  shell.preview.innerHTML = html;
  let previewHtml = html;
  const previewWrites = [];
  Object.defineProperty(shell.preview, "innerHTML", {
    configurable: true,
    get() { return previewHtml; },
    set(value) {
      previewWrites.push(String(value));
      previewHtml = String(value);
      // An innerHTML write removes the original SSR child from the live tree.
      for (const child of [...shell.preview.children]) child.remove();
    },
  });
  shell.previewArticle.innerHTML = html;
  const requests = [];
  const idleCallbacks = [];
  const home = {
    adapter: null,
    calls: [],
    copyResult: true,
    copyError: null,
    narrow: false,
    finderOptions: null,
  };
  const fetch = (url, init) => {
    const pending = deferred();
    const request = {
      url: String(url),
      init,
      settled: false,
      respond(body, { status = 200, statusText = "OK" } = {}) {
        this.settled = true;
        pending.resolve({
          ok: status >= 200 && status < 300,
          status,
          statusText,
          text: async () => body,
        });
      },
      reject(error) { this.settled = true; pending.reject(error); },
    };
    requests.push(request);
    return pending.promise;
  };
  installGlobals(t, {
    ...shell,
    fetch,
    requestIdleCallback(callback) {
      idleCallbacks.push(callback);
      return idleCallbacks.length;
    },
  });
  shell.window.requestIdleCallback = (callback) => {
    idleCallbacks.push(callback);
    return idleCallbacks.length;
  };
  globalThis.__homeTest = home;
  t.after(() => { delete globalThis.__homeTest; });

  const homeStub = `
    const home = () => globalThis.__homeTest;
    export function initialize(adapter, keyboard, leader) {
      home().adapter = adapter;
      home().calls.push(["initialize", keyboard, leader]);
    }
    export function initializeLayout() { return home().narrow; }
    export function refreshPreview() { home().calls.push(["refreshPreview"]); }
    export function refreshHelpCursor() { home().calls.push(["refreshHelpCursor"]); }
    export function placeHelpCursor(target) { home().calls.push(["placeHelpCursor", target]); }
    export function clearHelpSearch() { home().calls.push(["clearHelpSearch"]); }
    export function clearReadmeSearch() { home().calls.push(["clearReadmeSearch"]); }
    export function searchReadme(query) { home().calls.push(["searchReadme", query]); return 0; }
    export function searchHelp(query) { home().calls.push(["searchHelp", query]); return 0; }
    export function moveHelpMatch(direction) { home().calls.push(["moveHelpMatch", direction]); return { index: 0, count: 0 }; }
    export function consumeDrawerEntry() { return false; }
    export function setDrawerOpen(open) { home().calls.push(["setDrawerOpen", open]); }
    export function focusPreview() { home().calls.push(["focusPreview"]); }
    export function focusCommand() { home().calls.push(["focusCommand"]); }
    export function focusExplorer() { home().calls.push(["focusExplorer"]); }
    export function setCommandCaretToEnd() { home().calls.push(["setCommandCaretToEnd"]); }
    export function copyText(text) {
      home().calls.push(["copyText", text]);
      if (home().copyError !== null) return Promise.reject(home().copyError);
      return Promise.resolve(home().copyResult);
    }
    export function setKeyboardEnabled(enabled) { home().calls.push(["setKeyboardEnabled", enabled]); }
    export function applyLeader(leader) { home().calls.push(["applyLeader", leader]); }
    export function hideReadmeSearchHighlights() { home().calls.push(["hideReadmeSearchHighlights"]); }
    export function moveCursor(motion) { home().calls.push(["moveCursor", motion]); }
    export function followLink(open) { home().calls.push(["followLink", open]); return true; }
    export function jump(direction) { home().calls.push(["jump", direction]); }
    export function moveSearchMatch(direction) { home().calls.push(["moveSearchMatch", direction]); }
    export function jumpHeading(direction) { home().calls.push(["jumpHeading", direction]); }
  `;
  const regionStub = `
    export class Region {
      constructor(element) { this.element = element; }
      update(markup) {
        this.element.innerHTML = markup;
        this.element.renderHistory = [...(this.element.renderHistory ?? []), markup];
      }
    }
  `;
  const finderStub = `
    export function openFinder(options) {
      globalThis.__homeTest.finderOptions = options;
      return { close() { globalThis.__homeTest.calls.push(["finder.close"]); } };
    }
  `;
  const themeStub = `
    export function syncThemeToggle() {}
    export function toggleTheme() {}
  `;
  const storageStub = `
    export function readStorage() { return null; }
    export function writeStorage() {}
  `;
  const app = await importTypeScriptModule(appUrl, {
    "./dom.ts": moduleFor(regionStub),
    "./finder.ts": moduleFor(finderStub),
    "./theme.ts": moduleFor(themeStub),
    "./storage.ts": moduleFor(storageStub),
    "./home.js": moduleFor(homeStub),
  });
  // Query live parent/child relationships, not the fixture's retained node
  // references: removal/replacement must invalidate the SSR identity checks.
  shell.preview.className = "preview-scroll";
  shell.shell.append(shell.preview);
  shell.preview.append(shell.previewArticle);
  const queryShell = shell.shell.querySelector.bind(shell.shell);
  shell.shell.querySelector = (selector) => selector === ".preview-scroll"
    ? shell.shell.children.find((child) => child.classList.contains("preview-scroll")) ?? null
    : queryShell(selector);
  shell.preview.querySelector = (selector) => selector === ".readme-content"
    ? shell.preview.children.find((child) => child.classList.contains("readme-content")) ?? null
    : null;
  app.start();

  const adapter = home.adapter;
  const invoke = (method, ...args) => adapter.invokeMethodAsync(method, ...args);
  const clickAction = (action) => {
    const button = new FakeElement("button");
    button.dataset.action = action;
    button.closestResults.set("[data-action]", button);
    return shell.document.dispatch("click", { button: 0, target: button });
  };
  const clickHelpTag = (tag) => {
    const link = new FakeElement("a");
    link.dataset.helpTag = tag;
    link.closestResults.set(".help-pane a[data-help-tag]", link);
    return shell.document.dispatch("click", { button: 0, target: link });
  };
  const requestEnding = (suffix) => {
    const found = requests.find((request) =>
      !request.settled && new URL(request.url, "https://portfolio.test").pathname.endsWith(suffix));
    assert.ok(found, `expected a controlled fetch ending in ${suffix}; got ${requests.map(({ url }) => url).join(", ")}`);
    return found;
  };
  return {
    ...shell,
    previewWrites,
    app,
    home,
    requests,
    idleCallbacks,
    invoke,
    clickAction,
    clickHelpTag,
    requestEnding,
  };
}

test("start adopts selected SSR preview without replacing its node, refetching, or changing the route", async (t) => {
  const fixture = await createApp(t, { pathname: "/chrono/", html: "<h1>server article</h1>" });
  const previewNode = fixture.preview;
  const articleNode = fixture.previewArticle;
  assert.strictEqual(fixture.document.querySelector(".portfolio-shell").querySelector(".preview-scroll"), previewNode);
  assert.strictEqual(fixture.document.querySelector(".portfolio-shell").querySelector(".preview-scroll").querySelector(".readme-content"), articleNode);
  assert.equal(fixture.preview.innerHTML, "<h1>server article</h1>");
  assert.equal(fixture.previewArticle.innerHTML, "<h1>server article</h1>");
  assert.deepEqual(fixture.previewWrites, [], "the controller does not replace the SSR preview markup");
  assert.equal(fixture.requests.length, 0, "SSR article is adopted from the existing node, with no fetch");
  assert.deepEqual(fixture.historyCalls, []);
  assert.match(fixture.entryList.innerHTML, /chrono/);
  assert.match(fixture.entryList.innerHTML, /aria-current="true"/);
  assert.deepEqual(fixture.idleCallbacks.length, 1, "raw source prefetch is scheduled only through the controlled idle seam");
});

test("welcome startup adopts welcome markup and emits the initial explorer/status model", async (t) => {
  const fixture = await createApp(t, { html: "<section>SSR welcome</section>" });
  assert.equal(fixture.preview.innerHTML, "<section>SSR welcome</section>");
  assert.match(fixture.entryList.innerHTML, /featured\.md/);
  assert.doesNotMatch(fixture.entryList.innerHTML, /README\.md/);
  assert.match(fixture.status.innerHTML, /NVIMTREE/);
  assert.equal(fixture.home.calls.filter(([name]) => name === "initialize").length, 1);
  assert.equal(fixture.requests.length, 0);
});

test("controller navigation resolves B before stale A success and ignores A rejection after B is current", async (t) => {
  const fixture = await createApp(t);
  const openingA = fixture.invoke("OnInternalRepositoryLink", "chrono");
  const openingB = fixture.invoke("OnInternalRepositoryLink", "wezterm");
  await flushMicrotasks();
  assert.equal(fixture.requests.length, 2);
  const requestB = fixture.requestEnding("/fragments/wezterm.html");
  const requestA = fixture.requestEnding("/fragments/chrono.html");
  requestB.respond("<h1>current B</h1>");
  await openingB;
  assert.match(fixture.preview.innerHTML, /current B/);
  assert.match(fixture.preview.innerHTML, /data-repository="wezterm"/);
  requestA.respond("<h1>obsolete A</h1>");
  await openingA;
  assert.match(fixture.preview.innerHTML, /current B/);
  assert.doesNotMatch(fixture.preview.innerHTML, /obsolete A/);
  assert.deepEqual(fixture.historyCalls, [
    ["push", "/chrono/"],
    ["push", "/wezterm/"],
  ]);
});

test("controller suppresses a stale document rejection after the newer document has loaded", async (t) => {
  const fixture = await createApp(t);
  const openingA = fixture.invoke("OnInternalRepositoryLink", "chrono");
  await flushMicrotasks();
  const staleA = fixture.requestEnding("/fragments/chrono.html");
  const openingB = fixture.invoke("OnInternalRepositoryLink", "wezterm");
  await flushMicrotasks();
  const currentB = fixture.requestEnding("/fragments/wezterm.html");
  currentB.respond("<h1>stable B</h1>");
  await openingB;
  staleA.reject(new Error("obsolete A rejection"));
  await openingA;
  assert.match(fixture.preview.innerHTML, /stable B/);
  assert.doesNotMatch(fixture.preview.innerHTML, /obsolete A rejection|readme-load-error/);
  assert.doesNotMatch(fixture.commandForm.innerHTML, /obsolete A rejection/);
  assert.deepEqual(fixture.historyCalls, [
    ["push", "/chrono/"],
    ["push", "/wezterm/"],
  ]);
});

test("close while a document is loading prevents late success and failure from resurrecting preview", async (t) => {
  const fixture = await createApp(t);
  const pendingSuccess = fixture.invoke("OnInternalRepositoryLink", "chrono");
  await flushMicrotasks();
  fixture.clickAction("close-document");
  fixture.requestEnding("/fragments/chrono.html").respond("<h1>late success</h1>");
  await pendingSuccess;
  assert.match(fixture.preview.innerHTML, /Welcome|welcome|Select a file/i);
  assert.doesNotMatch(fixture.preview.innerHTML, /late success/);
  assert.doesNotMatch(fixture.status.innerHTML, /E484/);

  const pendingFailure = fixture.invoke("OnInternalRepositoryLink", "wezterm");
  await flushMicrotasks();
  fixture.clickAction("close-document");
  fixture.requestEnding("/fragments/wezterm.html").reject(new Error("late network failure"));
  await pendingFailure;
  assert.doesNotMatch(fixture.preview.innerHTML, /late network failure/);
  assert.doesNotMatch(fixture.status.innerHTML, /late network failure|E484/);
});

test("raw source failure leaves raw mode off with E484 and a later retry displays exact source", async (t) => {
  const fixture = await createApp(t, { pathname: "/chrono/", html: "<p>SSR article</p>" });
  const failed = fixture.invoke("OnKeyDown", "p", false);
  await flushMicrotasks();
  fixture.requestEnding("/raw/chrono.md").reject(new Error("source offline"));
  await failed;
  await flushMicrotasks();
  assert.match(fixture.commandForm.innerHTML, /E484: Can&#39;t open file README\.md: source offline/);
  assert.doesNotMatch(fixture.preview.innerHTML, /class="raw-readme"/);
  assert.equal(fixture.home.calls.some(([name]) => name === "copyText"), false);

  const retry = fixture.invoke("OnKeyDown", "p", false);
  await flushMicrotasks();
  fixture.requestEnding("/raw/chrono.md").respond("# current\r\nbody <tag>");
  await retry;
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
  assert.match(fixture.preview.innerHTML, /class="raw-readme"/);
  assert.match(
    fixture.preview.innerHTML,
    /<span class="raw-line"># current<\/span><span class="raw-line">body &lt;tag&gt;<\/span>/,
  );
  assert.doesNotMatch(fixture.preview.innerHTML, /source offline/);
});

test("help page changes use only current completion and help back restores the saved page", async (t) => {
  const fixture = await createApp(t);
  fixture.clickAction("help");
  await flushMicrotasks();
  const first = fixture.requestEnding("/help-fragments/help.html");
  fixture.clickHelpTag("clipboard.txt");
  await flushMicrotasks();
  const second = fixture.requestEnding("/help-fragments/clipboard.html");
  second.respond("<section>clipboard help</section>");
  await flushMicrotasks();
  assert.match(fixture.helpScroll.innerHTML, /clipboard help/);
  first.respond("<section>stale index help</section>");
  await flushMicrotasks();
  assert.match(fixture.helpScroll.innerHTML, /clipboard help/);
  assert.doesNotMatch(fixture.helpScroll.innerHTML, /stale index help/);

  await fixture.invoke("OnHelpKey", "back");
  assert.match(fixture.helpScroll.innerHTML, /stale index help/);
  assert.equal(fixture.shell.dataset.help, "open");
  assert.match(fixture.historyCalls.map(([, url]) => url).join(" "), /help/);
});

test("help rejection from an obsolete page cannot replace the active page or expose a stale error", async (t) => {
  const fixture = await createApp(t);
  fixture.clickAction("help");
  await flushMicrotasks();
  const obsolete = fixture.requestEnding("/help-fragments/help.html");
  fixture.clickHelpTag("clipboard.txt");
  await flushMicrotasks();
  fixture.requestEnding("/help-fragments/clipboard.html").respond("<section>current help</section>");
  await flushMicrotasks();
  obsolete.reject(new Error("obsolete help rejection"));
  await flushMicrotasks();
  assert.match(fixture.helpScroll.innerHTML, /current help/);
  assert.doesNotMatch(fixture.helpScroll.innerHTML, /obsolete help rejection/);
  assert.doesNotMatch(fixture.commandForm.innerHTML, /E149|obsolete help rejection/);
  assert.equal(fixture.shell.dataset.help, "open");
});

test("closing help before rejection suppresses stale error; empty tag stack reports E73 without a page", async (t) => {
  const fixture = await createApp(t);
  fixture.clickAction("help");
  await flushMicrotasks();
  fixture.clickAction("close-help");
  fixture.requestEnding("/help-fragments/help.html").reject(new Error("closed help failure"));
  await flushMicrotasks();
  assert.equal(fixture.shell.dataset.help, "closed");
  assert.doesNotMatch(fixture.commandForm.innerHTML, /E149|closed help failure/);
  assert.doesNotMatch(fixture.helpScroll.innerHTML, /closed help failure/);

  await fixture.invoke("OnHelpKey", "back");
  assert.match(fixture.commandForm.innerHTML, /E73: Tag stack empty/);
  assert.equal(fixture.shell.dataset.help, "closed");
  assert.equal(fixture.requests.length, 1, "empty stack does not request or invent a help page");
});

test("popstate restores document, help and welcome without extra history pushes and reloads only an unknown route", async (t) => {
  const fixture = await createApp(t);
  const opening = fixture.invoke("OnInternalRepositoryLink", "chrono");
  await flushMicrotasks();
  fixture.requestEnding("/fragments/chrono.html").respond("<article>history document</article>");
  await opening;
  const beforePop = fixture.historyCalls.length;
  fixture.location.pathname = "/help/clipboard/";
  fixture.window.dispatch("popstate", { state: null });
  await flushMicrotasks();
  fixture.requestEnding("/help-fragments/clipboard.html").respond("<section>history help</section>");
  await flushMicrotasks();
  assert.equal(fixture.shell.dataset.help, "open");
  assert.match(fixture.helpScroll.innerHTML, /history help/);
  assert.equal(fixture.historyCalls.length, beforePop, "popstate restoration does not push a duplicate route");

  fixture.location.pathname = "/";
  fixture.window.dispatch("popstate", { state: null });
  assert.equal(fixture.shell.dataset.help, "closed");
  assert.match(fixture.preview.innerHTML, /welcome/i);
  assert.equal(fixture.historyCalls.length, beforePop);

  fixture.location.pathname = "/not-a-document/";
  fixture.window.dispatch("popstate", { state: null });
  assert.equal(fixture.location.reloadCalls, 1);
  assert.equal(fixture.historyCalls.length, beforePop);
});

test("clipboard success reports copied source and denial reports E484 without a success message", async (t) => {
  const success = await createApp(t, { pathname: "/chrono/", html: "<p>SSR</p>" });
  const copy = success.invoke("OnKeyDown", "<C-c>", false);
  await flushMicrotasks();
  success.requestEnding("/raw/chrono.md").respond("one\ntwo");
  await copy;
  assert.deepEqual(success.home.calls.filter(([name]) => name === "copyText"), [
    ["copyText", "one\ntwo"],
  ]);
  assert.match(success.commandForm.innerHTML, /2 lines yanked into/);
  assert.doesNotMatch(success.commandForm.innerHTML, /clipboard: Browser denied access/);

  const denied = await createApp(t, { pathname: "/chrono/", html: "<p>SSR</p>" });
  denied.home.copyResult = false;
  const deniedCopy = denied.invoke("OnKeyDown", "<C-c>", false);
  await flushMicrotasks();
  denied.requestEnding("/raw/chrono.md").respond("private\r\nsource");
  await deniedCopy;
  assert.deepEqual(denied.home.calls.filter(([name]) => name === "copyText"), [
    ["copyText", "private\r\nsource"],
  ]);
  assert.match(denied.commandForm.innerHTML, /clipboard: Browser denied access/);
  assert.doesNotMatch(denied.commandForm.innerHTML, /yanked into/);

  const rejected = await createApp(t, { pathname: "/chrono/", html: "<p>SSR</p>" });
  const clipboardFailure = new Error("clipboard promise rejected");
  rejected.home.copyError = clipboardFailure;
  const rejectedCopy = rejected.invoke("OnKeyDown", "<C-c>", false);
  await flushMicrotasks();
  rejected.requestEnding("/raw/chrono.md").respond("one\ntwo");
  await assert.rejects(rejectedCopy, (error) => error === clipboardFailure);
  assert.deepEqual(rejected.home.calls.filter(([name]) => name === "copyText"), [
    ["copyText", "one\ntwo"],
  ]);
  assert.doesNotMatch(rejected.commandForm.innerHTML, /yanked into|clipboard: Browser denied access/);
});

test("controller finder wiring passes the source loader and opens the selected result through navigation", async (t) => {
  const fixture = await createApp(t);
  await fixture.invoke("OnKeyDown", "<C-p>", false);
  assert.equal(typeof fixture.home.finderOptions.loadSource, "function");
  const sourceEntry = { name: "Chrono", repository: "chrono" };
  const sourcePromise = fixture.home.finderOptions.loadSource(sourceEntry);
  await flushMicrotasks();
  fixture.requestEnding("/raw/chrono.md").respond("# finder source");
  assert.equal(await sourcePromise, "# finder source");
  await flushMicrotasks();

  fixture.home.finderOptions.onOpen(sourceEntry);
  await flushMicrotasks();
  assert.match(fixture.preview.innerHTML, /Loading README/);
  fixture.requestEnding("/fragments/chrono.html").respond("<h1>opened from finder</h1>");
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
  assert.match(fixture.preview.innerHTML, /opened from finder/);
  assert.ok(fixture.home.calls.some(([name]) => name === "focusPreview"));
});

test("document popstate from welcome renders the requested document without pushing history", async (t) => {
  const fixture = await createApp(t, { html: "<section>SSR welcome</section>" });
  assert.deepEqual(fixture.historyCalls, []);
  fixture.location.pathname = "/chrono/";
  fixture.window.dispatch("popstate", { state: null });
  await flushMicrotasks();
  assert.deepEqual(fixture.requests.map(({ url }) => url), ["/fragments/chrono.html"]);
  assert.match(fixture.preview.innerHTML, /Loading README/);
  assert.deepEqual(fixture.historyCalls, [], "the loading render does not push history");

  fixture.requestEnding("/fragments/chrono.html").respond("<h1>Chrono restored by history</h1>");
  // The event listener intentionally returns void; drain its controlled fetch
  // and rendering continuations rather than waiting on wall-clock time.
  for (let turn = 0; turn < 8; turn++) await Promise.resolve();
  assert.match(fixture.preview.innerHTML, /<h1>Chrono restored by history<\/h1>/);
  assert.match(fixture.preview.innerHTML, /data-repository="chrono"/);
  assert.doesNotMatch(fixture.preview.innerHTML, /Loading README|SSR welcome/);
  assert.equal(fixture.shell.dataset.reading, "true");
  assert.equal(fixture.location.pathname, "/chrono/");
  assert.deepEqual(fixture.historyCalls, [], "completion also leaves the history stack untouched");
  assert.equal(fixture.location.reloadCalls, 0);
});
