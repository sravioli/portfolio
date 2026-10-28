import assert from "node:assert/strict";
import test from "node:test";
import { dataModule, importTypeScriptModule } from "../build/helpers/isolated-typescript.mjs";
import { FakeElement, FakeEventTarget, installGlobals } from "./helpers/isolated-client-fixture.mjs";

const mainUrl = new URL("../../src/client/main.ts", import.meta.url);
let nextModule = 0;

async function createMain(t, { startError = null } = {}) {
  const window = new FakeEventTarget();
  const document = new FakeEventTarget();
  const errorUi = new FakeElement("div");
  const dismiss = new FakeElement("button");
  dismiss.className = "dismiss";
  const reload = new FakeElement("button");
  reload.className = "reload";
  errorUi.querySelector = (selector) =>
    selector === ".dismiss" ? dismiss : selector === ".reload" ? reload : null;
  document.getElementById = (id) => id === "error-ui" ? errorUi : null;
  const location = {
    pathname: "/",
    hash: "",
    href: "https://portfolio.test/",
    reloadCalls: 0,
    reload() { this.reloadCalls++; },
  };
  installGlobals(t, { window, document, location });
  const startCalls = [];
  globalThis.__mainStart = () => {
    startCalls.push("start");
    if (startError !== null) throw startError;
  };
  t.after(() => { delete globalThis.__mainStart; });
  const stub = dataModule(
    `export function start() { return globalThis.__mainStart(); }\n// isolated main instance ${nextModule++}`,
  );
  let module;
  let importError;
  try {
    module = await importTypeScriptModule(mainUrl, { "./app.ts": stub });
  } catch (error) {
    importError = error;
  }
  return { module, importError, window, document, errorUi, dismiss, reload, location, startCalls };
}

test("main installs runtime error and rejection listeners and dismissal only hides the visible UI", async (t) => {
  const fixture = await createMain(t);
  assert.deepEqual(fixture.startCalls, ["start"]);
  assert.equal(fixture.errorUi.classList.contains("visible"), false);
  assert.equal(fixture.window.listeners.get("error").length, 1);
  assert.equal(fixture.window.listeners.get("unhandledrejection").length, 1);

  fixture.window.dispatch("error", { error: new Error("runtime failure") });
  assert.equal(fixture.errorUi.classList.contains("visible"), true);
  fixture.errorUi.classList.remove("visible");
  fixture.window.dispatch("unhandledrejection", { reason: "non-Error rejection" });
  assert.equal(fixture.errorUi.classList.contains("visible"), true);

  fixture.dismiss.dispatch("click");
  assert.equal(fixture.errorUi.classList.contains("visible"), false);
  assert.equal(fixture.location.reloadCalls, 0);
  assert.deepEqual(fixture.startCalls, ["start"], "dismissal does not restart the app");
});

test("main reload button prevents its default and calls the isolated reload exactly once", async (t) => {
  const fixture = await createMain(t);
  fixture.errorUi.classList.add("visible");
  const event = fixture.reload.dispatch("click");
  assert.equal(event.defaultPrevented, true);
  assert.equal(fixture.location.reloadCalls, 1);
  assert.equal(fixture.errorUi.classList.contains("visible"), true);
  assert.deepEqual(fixture.startCalls, ["start"]);
});

test("main Enter restart guard ignores hidden, non-Enter and dismiss-target events", async (t) => {
  const fixture = await createMain(t);
  let event = fixture.document.dispatch("keydown", { key: "Enter" });
  assert.equal(event.defaultPrevented, false);
  assert.equal(event.immediatePropagationStopped, false);

  fixture.errorUi.classList.add("visible");
  event = fixture.document.dispatch("keydown", { key: "Escape" });
  assert.equal(event.defaultPrevented, false);
  assert.equal(event.immediatePropagationStopped, false);

  const dismissChild = new FakeElement("span");
  dismissChild.closestResults.set(".dismiss", fixture.dismiss);
  event = fixture.document.dispatch("keydown", { key: "Enter", target: dismissChild });
  assert.equal(event.defaultPrevented, false);
  assert.equal(event.immediatePropagationStopped, false);
  assert.equal(fixture.location.reloadCalls, 0);
  assert.equal(fixture.errorUi.classList.contains("visible"), true);
});

test("main visible non-dismiss Enter prevents defaults, stops immediately, and reloads once", async (t) => {
  const fixture = await createMain(t);
  fixture.errorUi.classList.add("visible");
  const other = new FakeElement("input");
  const event = fixture.document.dispatch("keydown", { key: "Enter", target: other });
  assert.equal(event.defaultPrevented, true);
  assert.equal(event.propagationStopped, true);
  assert.equal(event.immediatePropagationStopped, true);
  assert.equal(fixture.location.reloadCalls, 1);
  assert.equal(fixture.errorUi.classList.contains("visible"), true);
});

test("main exposes a synchronous startup exception in the UI and rethrows the same value", async (t) => {
  const thrown = new Error("startup exploded");
  const fixture = await createMain(t, { startError: thrown });
  assert.equal(fixture.importError, thrown, "the side-effect import rejects with the original thrown object");
  assert.equal(fixture.errorUi.classList.contains("visible"), true);
  assert.deepEqual(fixture.startCalls, ["start"]);
  assert.equal(fixture.location.reloadCalls, 0);
});

test("isolated main imports register one listener set per fresh window and start once each", async (t) => {
  const first = await createMain(t);
  const second = await createMain(t);
  assert.equal(first.window.listeners.get("error").length, 1);
  assert.equal(first.window.listeners.get("unhandledrejection").length, 1);
  assert.equal(second.window.listeners.get("error").length, 1);
  assert.equal(second.window.listeners.get("unhandledrejection").length, 1);
  assert.deepEqual(first.startCalls, ["start"]);
  assert.deepEqual(second.startCalls, ["start"]);
});
