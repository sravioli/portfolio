import assert from "node:assert/strict";
import test from "node:test";
import { dataModule, importTypeScriptModule } from "../build/helpers/isolated-typescript.mjs";
import {
  FakeElement,
  FakeEventTarget,
  deferred,
  flushMicrotasks,
  installGlobals,
} from "./helpers/isolated-client-fixture.mjs";

const finderUrl = new URL("../../src/client/finder.ts", import.meta.url);
const entryA = { name: "Alpha", repository: "alpha", readmePath: "alpha/README.md" };
const entryB = { name: "Beta", repository: "beta", readmePath: "beta/README.md" };
const entryC = { name: "Gamma", repository: "gamma", readmePath: "gamma/README.md" };
const results = [entryA, entryB, entryC].map((entry) => ({ entry, path: `${entry.repository}/README.md`, matches: [] }));

function fakeClock(t) {
  const original = globalThis.setTimeout;
  const tasks = [];
  let now = 0;
  globalThis.setTimeout = (callback, delay = 0, ...args) => {
    const task = { callback: () => callback(...args), delay, due: now + delay, fired: false };
    tasks.push(task);
    return tasks.length;
  };
  t.after(() => { globalThis.setTimeout = original; });
  return {
    tasks,
    advance(milliseconds) {
      now += milliseconds;
      for (const task of tasks) {
        if (!task.fired && task.due <= now) {
          task.fired = true;
          task.callback();
        }
      }
    },
  };
}

async function createFinder(t, {
  narrow = false,
  priorFocus,
  loadSource = async (entry) => `${entry.repository} preview`,
  searchFor = (query) => query === "empty" ? [] : results,
} = {}) {
  const body = new FakeElement("body");
  const document = {
    body,
    activeElement: priorFocus === "body" ? body : priorFocus ?? new FakeElement("button"),
    createElement(tag) {
      const dialog = new FakeElement(tag);
      dialog.ownerDocument = document;
      dialog.input = new FakeElement("input");
      dialog.input.ownerDocument = document;
      dialog.querySelector = (selector) => selector === "input" ? dialog.input : null;
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; };
      return dialog;
    },
  };
  if (document.activeElement.ownerDocument === undefined)
    document.activeElement.ownerDocument = document;
  const media = new FakeEventTarget();
  media.matches = narrow;
  const viewport = new FakeEventTarget();
  viewport.height = 720;
  viewport.offsetTop = 12;
  const window = {
    matchMedia: () => media,
    visualViewport: viewport,
  };
  installGlobals(t, { document, window });

  const models = [];
  globalThis.__finderSearch = searchFor;
  globalThis.__finderModels = models;
  t.after(() => {
    delete globalThis.__finderSearch;
    delete globalThis.__finderModels;
  });
  const finderModule = await importTypeScriptModule(finderUrl, {
      "../lib/file-search.ts": dataModule(`
        export const totalCount = 3;
        export function search(query) { return globalThis.__finderSearch(query); }
      `),
      "../lib/layout.ts": dataModule(`export const NARROW_QUERY = "(max-width: 700px)";`),
      "../lib/view.ts": dataModule(`
        export function renderFinder(model) { return model; }
      `),
      "./dom.ts": dataModule(`
        export class Region {
          constructor(element) { this.element = element; }
          update(model) {
            this.element.finderModel = model;
            globalThis.__finderModels.push({ ...model, results: [...model.results] });
          }
        }
      `),
    });
  const opened = [];
  const closed = [];
  const finder = finderModule.openFinder({
    loadSource,
    onOpen(entry) {
      opened.push({ entry, removed: !dialog.isConnected, focus: document.activeElement });
    },
    onClose() { closed.push("closed"); },
  });
  t.after(() => finder.close());
  const dialog = body.children[0];
  assert.ok(dialog, "openFinder appends one modal to the document body");
  await flushMicrotasks();
  return { finder, dialog, document, body, media, viewport, models, opened, closed };
}

test("isolated client event fixture removes listeners and honors immediate-stop semantics", () => {
  const target = new FakeEventTarget();
  const calls = [];
  const removed = () => calls.push("removed");
  target.addEventListener("key", () => {
    calls.push("first");
    target.removeEventListener("key", removed);
  });
  target.addEventListener("key", removed);
  target.addEventListener("key", (event) => {
    calls.push("stop");
    event.stopImmediatePropagation();
  });
  target.addEventListener("key", () => calls.push("unreached"));
  const event = target.dispatch("key", { key: "Enter" });
  assert.deepEqual(calls, ["first", "stop"]);
  assert.equal(event.key, "Enter");
  assert.equal(event.defaultPrevented, false);
  assert.equal(event.immediatePropagationStopped, true);
});

test("finder dismissals restore only connected focus, dispose layout listeners, and close once", async (t) => {
  for (const dismissal of ["Escape", "cancel", "close action", "explicit close", "body focus"]) {
    await t.test(dismissal, async (t) => {
      const priorFocus = new FakeElement("button");
      const fixture = await createFinder(t, {
        priorFocus: dismissal === "body focus" ? "body" : priorFocus,
      });
      const { finder, dialog, document, body, media, viewport, closed } = fixture;
      if (dismissal === "Escape")
        dialog.dispatch("keydown", { key: "Escape", target: dialog });
      else if (dismissal === "cancel") {
        const event = dialog.dispatch("cancel");
        assert.equal(event.defaultPrevented, true);
      } else if (dismissal === "close action") {
        const action = new FakeElement("button");
        action.dataset.finderAction = "close";
        action.closestResults.set("[data-finder-action]", action);
        dialog.dispatch("click", { target: action });
      } else finder.close();

      assert.equal(dialog.isConnected, false);
      assert.equal(dialog.open, false);
      assert.equal(body.children.length, 0);
      assert.deepEqual(closed, ["closed"]);
      assert.equal(document.activeElement, dismissal === "body focus" ? document.body : priorFocus);
      assert.equal(priorFocus.focusCalls.length, dismissal === "body focus" ? 0 : 1);
      assert.equal(document.body.focusCalls.length, dismissal === "body focus" ? 1 : 0);
      assert.equal(media.listeners.get("change")?.length ?? 0, 0);
      assert.equal(viewport.listeners.get("resize")?.length ?? 0, 0);
      assert.equal(viewport.listeners.get("scroll")?.length ?? 0, 0);

      dialog.dispatch("keydown", { key: "Escape", target: dialog });
      finder.close();
      assert.deepEqual(closed, ["closed"], "late events and repeated close cannot call onClose again");
      assert.equal(priorFocus.focusCalls.length, dismissal === "body focus" ? 0 : 1);
    });
  }
});

test("finder skips restoration for a disconnected prior target and opens selected entries after disposal", async (t) => {
  const priorFocus = new FakeElement("button");
  const fixture = await createFinder(t, { priorFocus });
  priorFocus.isConnected = false;
  const selected = new FakeElement("div");
  selected.dataset.index = "1";
  selected.closestResults.set(".finder-result[data-index]", selected);
  fixture.dialog.dispatch("click", { target: selected });
  assert.deepEqual(fixture.opened, [{ entry: entryB, removed: true, focus: fixture.document.activeElement }]);
  assert.deepEqual(fixture.closed, []);
  assert.equal(fixture.dialog.isConnected, false);
  assert.equal(fixture.document.activeElement, fixture.dialog.input);
  assert.equal(priorFocus.focusCalls.length, 0);
  fixture.finder.close();
  assert.equal(fixture.opened.length, 1);
  assert.deepEqual(fixture.closed, []);

  const empty = await createFinder(t, { searchFor: (query) => query === "" ? [] : results });
  empty.dialog.dispatch("keydown", { key: "Enter", target: empty.dialog });
  assert.deepEqual(empty.opened, [], "Enter cannot open a nonexistent result");
  assert.deepEqual(empty.closed, []);
});

test("finder keeps the newest preview on stale success or failure and ignores completion after close", async (t) => {
  const first = deferred();
  const second = deferred();
  const calls = [];
  const fixture = await createFinder(t, {
    loadSource(entry) {
      calls.push(entry.repository);
      return entry === entryA ? first.promise : second.promise;
    },
  });
  assert.deepEqual(calls, ["alpha"]);
  assert.equal(fixture.models.at(-1).loading, true);

  fixture.dialog.dispatch("keydown", { key: "ArrowDown", target: fixture.dialog });
  assert.deepEqual(calls, ["alpha", "beta"]);
  second.resolve("newest beta source");
  await flushMicrotasks();
  assert.deepEqual(fixture.models.at(-1), {
    query: "", results, totalCount: 3, selectedIndex: 1,
    loading: false, error: null, preview: "newest beta source",
  });
  first.resolve("obsolete alpha source");
  await flushMicrotasks();
  assert.equal(fixture.models.at(-1).preview, "newest beta source");

  const staleFailure = deferred();
  const active = deferred();
  const failedRace = await createFinder(t, {
    loadSource(entry) { return entry === entryA ? staleFailure.promise : active.promise; },
  });
  failedRace.dialog.dispatch("keydown", { key: "ArrowDown", target: failedRace.dialog });
  active.resolve("active");
  await flushMicrotasks();
  staleFailure.reject(new Error("obsolete failure"));
  await flushMicrotasks();
  assert.equal(failedRace.models.at(-1).preview, "active");
  assert.equal(failedRace.models.at(-1).error, null);

  const pending = deferred();
  const closed = await createFinder(t, { loadSource: () => pending.promise });
  const before = closed.models.length;
  closed.finder.close();
  pending.reject("late non-Error failure");
  await flushMicrotasks();
  assert.equal(closed.models.length, before, "closed finder does not render late results");
  assert.deepEqual(closed.closed, ["closed"]);

  const pendingSuccess = deferred();
  const closedSuccess = await createFinder(t, { loadSource: () => pendingSuccess.promise });
  const successRenderCount = closedSuccess.models.length;
  closedSuccess.finder.close();
  pendingSuccess.resolve("late success");
  await flushMicrotasks();
  assert.equal(closedSuccess.models.length, successRenderCount);
  assert.deepEqual(closedSuccess.closed, ["closed"]);
});

test("finder displays exact errors and retry performs one fresh acquisition", async (t) => {
  let attempts = 0;
  const fixture = await createFinder(t, {
    loadSource: async () => {
      attempts++;
      if (attempts === 1) throw new Error("offline");
      if (attempts === 2) throw "permission denied";
      return "recovered source";
    },
  });
  assert.equal(fixture.models.at(-1).loading, false);
  assert.equal(fixture.models.at(-1).error, "offline");
  const retry = new FakeElement("button");
  retry.dataset.finderAction = "retry";
  retry.closestResults.set("[data-finder-action]", retry);
  fixture.dialog.dispatch("click", { target: retry });
  await flushMicrotasks();
  assert.equal(attempts, 2);
  assert.equal(fixture.models.at(-1).error, "permission denied");
  fixture.dialog.dispatch("click", { target: retry });
  await flushMicrotasks();
  assert.equal(attempts, 3);
  assert.deepEqual(fixture.models.at(-1), {
    query: "", results, totalCount: 3, selectedIndex: 0,
    loading: false, error: null, preview: "recovered source",
  });
});

test("finder debounces at 149/150 ms and invalidates pending completions on newer input", async (t) => {
  const clock = fakeClock(t);
  const originalA = deferred();
  const calls = [];
  const fixture = await createFinder(t, {
    loadSource(entry) {
      calls.push(entry.repository);
      return calls.length === 1 ? originalA.promise : Promise.resolve(`${entry.repository} source`);
    },
    searchFor(query) {
      if (query === "empty") return [];
      if (query === "beta") return [results[1]];
      if (query === "gamma") return [results[2]];
      return results;
    },
  });
  assert.deepEqual(calls, ["alpha"]);
  fixture.dialog.input.value = "beta";
  fixture.dialog.dispatch("input", { target: fixture.dialog.input });
  assert.deepEqual(calls, ["alpha"], "new query waits for the debounce interval");
  originalA.resolve("old source");
  await flushMicrotasks();
  assert.equal(fixture.models.at(-1).preview, null, "new input invalidates older in-flight work immediately");

  fixture.dialog.input.value = "gamma";
  fixture.dialog.dispatch("input", { target: fixture.dialog.input });
  clock.advance(149);
  await flushMicrotasks();
  assert.deepEqual(calls, ["alpha"]);
  clock.advance(1);
  await flushMicrotasks();
  assert.deepEqual(calls, ["alpha", "gamma"], "only the latest query acquires a preview at 150 ms");
  assert.equal(fixture.models.at(-1).query, "gamma");
  assert.equal(fixture.models.at(-1).selectedIndex, 0);
  assert.equal(fixture.models.at(-1).preview, "gamma source");
});

test("finder empty results and narrow view suppress acquisition while layout changes resync the viewport", async (t) => {
  let calls = 0;
  const fixture = await createFinder(t, {
    narrow: true,
    loadSource: async () => { calls++; return "source"; },
    searchFor: (query) => query === "empty" ? [] : results,
  });
  assert.equal(calls, 0);
  fixture.dialog.input.value = "empty";
  fixture.dialog.dispatch("input", { target: fixture.dialog.input });
  assert.equal(fixture.models.at(-1).results.length, 0);
  fixture.media.matches = false;
  fixture.media.dispatch("change");
  assert.equal(calls, 0, "layout changes do not acquire when there are no results");
  const clock = fakeClock(t);
  fixture.dialog.input.value = "";
  fixture.dialog.dispatch("input", { target: fixture.dialog.input });
  clock.advance(150);
  await flushMicrotasks();
  assert.equal(calls, 1);

  fixture.viewport.height = 640;
  fixture.viewport.offsetTop = 24;
  fixture.viewport.dispatch("resize");
  assert.equal(fixture.dialog.style.properties.get("--finder-viewport-height"), "640px");
  assert.equal(fixture.dialog.style.properties.get("--finder-viewport-top"), "24px");
  fixture.viewport.height = 620;
  fixture.viewport.offsetTop = 30;
  fixture.viewport.dispatch("scroll");
  assert.equal(fixture.dialog.style.properties.get("--finder-viewport-height"), "620px");
  assert.equal(fixture.dialog.style.properties.get("--finder-viewport-top"), "30px");
  fixture.media.matches = true;
  fixture.media.dispatch("change");
  assert.equal(calls, 1, "switching to narrow layout suppresses another preview request");
  assert.equal(fixture.models.at(-1).loading, false);
});

test("finder query resets selection, clamps navigation, and ignores composition and ordinary keys", async (t) => {
  const fixture = await createFinder(t);
  const select = (key, extra = {}) => fixture.dialog.dispatch("keydown", { key, target: fixture.dialog, ...extra });
  const initialCalls = fixture.models.length;
  const ordinary = select("x");
  const composing = select("ArrowDown", { isComposing: true });
  assert.equal(ordinary.defaultPrevented, false);
  assert.equal(composing.defaultPrevented, false);
  assert.equal(fixture.models.length, initialCalls);

  const up = select("ArrowUp");
  assert.equal(up.defaultPrevented, true);
  assert.equal(fixture.models.at(-1).selectedIndex, 0);
  for (const key of ["n", "j", "ArrowDown", "ArrowDown", "ArrowDown"])
    select(key, { ctrlKey: key === "n" || key === "j" });
  assert.equal(fixture.models.at(-1).selectedIndex, 2);
  select("k", { ctrlKey: true });
  assert.equal(fixture.models.at(-1).selectedIndex, 1);
  select("p", { ctrlKey: true });
  assert.equal(fixture.models.at(-1).selectedIndex, 0);
  select("n", { ctrlKey: true });
  assert.equal(fixture.models.at(-1).selectedIndex, 1);

  fixture.dialog.input.value = "filtered";
  globalThis.__finderSearch = (query) => query === "filtered" ? [results[2]] : results;
  fixture.dialog.dispatch("input", { target: fixture.dialog.input });
  assert.equal(fixture.models.at(-1).selectedIndex, 0);
  assert.equal(fixture.models.at(-1).query, "filtered");

  const callsBeforeButtonEnter = fixture.opened.length;
  const button = new FakeElement("button");
  const enter = fixture.dialog.dispatch("keydown", { key: "Enter", target: button });
  assert.equal(enter.defaultPrevented, false);
  assert.equal(enter.propagationStopped, true);
  assert.equal(fixture.opened.length, callsBeforeButtonEnter, "button Enter cannot fall through to opening the selected file");
  assert.equal(fixture.dialog.isConnected, true);
});

test("finder dialog Enter opens the chosen nonempty entry once after disposal without dismissal", async (t) => {
  const priorFocus = new FakeElement("button");
  const fixture = await createFinder(t, { priorFocus });
  // The generic fixture aliases element constructors; distinguish actual
  // buttons here so a dialog-target Enter exercises the non-button branch.
  globalThis.HTMLButtonElement = class extends FakeElement {};
  fixture.dialog.dispatch("keydown", { key: "ArrowDown", target: fixture.dialog });
  assert.equal(fixture.models.at(-1).selectedIndex, 1);
  const enter = fixture.dialog.dispatch("keydown", { key: "Enter", target: fixture.dialog });

  assert.equal(enter.defaultPrevented, true);
  assert.deepEqual(fixture.opened, [
    { entry: entryB, removed: true, focus: fixture.dialog.input },
  ]);
  assert.deepEqual(fixture.closed, []);
  assert.equal(fixture.dialog.open, false);
  assert.equal(fixture.dialog.isConnected, false);
  assert.deepEqual(fixture.body.children, []);
  assert.equal(fixture.media.listeners.get("change")?.length ?? 0, 0);
  assert.equal(fixture.viewport.listeners.get("resize")?.length ?? 0, 0);
  assert.equal(fixture.viewport.listeners.get("scroll")?.length ?? 0, 0);
  assert.equal(priorFocus.focusCalls.length, 0);
  assert.equal(fixture.document.activeElement, fixture.dialog.input);

  fixture.dialog.dispatch("keydown", { key: "Enter", target: fixture.dialog });
  fixture.finder.close();
  assert.equal(fixture.opened.length, 1);
  assert.deepEqual(fixture.closed, []);
});

test("finder widening with unchanged nonempty results loads and renders the selected source", async (t) => {
  const source = deferred();
  const acquired = [];
  const fixture = await createFinder(t, {
    narrow: true,
    loadSource(entry) {
      acquired.push(entry);
      return source.promise;
    },
  });
  fixture.dialog.dispatch("keydown", { key: "ArrowDown", target: fixture.dialog });
  assert.deepEqual(acquired, []);
  assert.deepEqual(fixture.models.at(-1), {
    query: "", results, totalCount: 3, selectedIndex: 1,
    loading: false, error: null, preview: null,
  });

  fixture.media.matches = false;
  fixture.media.dispatch("change");
  assert.deepEqual(acquired, [entryB]);
  assert.deepEqual(fixture.models.at(-1), {
    query: "", results, totalCount: 3, selectedIndex: 1,
    loading: true, error: null, preview: null,
  });
  source.resolve("# Beta after widening\nselected source");
  await flushMicrotasks();
  assert.deepEqual(acquired, [entryB], "widening acquires the selected source exactly once");
  assert.deepEqual(fixture.models.at(-1), {
    query: "", results, totalCount: 3, selectedIndex: 1,
    loading: false, error: null, preview: "# Beta after widening\nselected source",
  });
});
