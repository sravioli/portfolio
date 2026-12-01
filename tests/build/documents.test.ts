import assert from "node:assert/strict";
import test from "node:test";
import { documentAssetPaths } from "../../src/build/documents.ts";
import { allEntries, find, rootEntry } from "../../src/lib/catalog.ts";
import { getStaticPaths as fragmentPaths } from "../../src/pages/fragments/[key].html.ts";
import { getStaticPaths as rawPaths } from "../../src/pages/raw/[key].md.ts";

test("asset paths enumerate every catalog entry once in catalog order", () => {
  const paths = documentAssetPaths();
  const documents = allEntries().filter((entry) => entry.repository.length > 0);
  assert.deepEqual(paths.map(({ props }) => props.entry), documents);
  const keys = paths.map(({ params }) => params.key);
  assert.equal(new Set(keys).size, documents.length);
  assert.ok(keys.every((key) => !key.includes("/")));
  assert.deepEqual(paths[0], { params: { key: "featured.md" }, props: { entry: find("featured.md") } });
  assert.deepEqual(paths.find(({ params }) => params.key === "memo.wz"), {
    params: { key: "memo.wz" },
    props: { entry: find("memo.wz") },
  });
  assert.deepEqual(paths.find(({ params }) => params.key === "featured.md"), {
    params: { key: "featured.md" },
    props: { entry: find("featured.md") },
  });
});

test("fragment and raw routes use the shared asset enumeration", () => {
  assert.equal(fragmentPaths, documentAssetPaths);
  assert.equal(rawPaths, documentAssetPaths);
});

import { dataModule, importTypeScriptModule } from "./helpers/isolated-typescript.mjs";
import { entryForKey } from "../../src/build/documents.ts";

const rootDocumentEntry = {
  name: "sravioli",
  repository: "",
  description: "Root",
  readmePath: "README.md",
  children: [],
  isProjectFile: false,
  isReadmeLocal: true,
};
const documentEntry = (repository: string) => ({
  name: repository,
  repository,
  description: `${repository} document`,
  readmePath: "README.md",
  children: [],
  isProjectFile: false,
  isReadmeLocal: false,
});
const documentsUrl = new URL("../../src/build/documents.ts", import.meta.url);

async function freshDocuments(entries: readonly object[], sourceFor: (entry: any) => Promise<string>) {
  const catalogModule = dataModule(`
    export const entries = ${JSON.stringify(entries)};
    export const rootEntry = entries[0];
    export const find = (key) => entries.find((entry) => entry.repository === key) ?? null;
  `);
  const routesModule = dataModule(`
    export const documentKey = (entry) => entry.repository === "" ? "readme" : entry.repository;
  `);
  const markdownModule = dataModule(`
    export const state = { calls: [] };
    export const renderMarkdown = (source, entry) => {
      state.calls.push([source, entry]);
      return \`<article data-document="\${entry.repository}">\${source}</article>\`;
    };
  `);
  const readmesModule = dataModule(`
    import { entries } from ${JSON.stringify(catalogModule)};
    export const state = { calls: [], sourceFor: async () => "" };
    export const documentEntries = () => entries;
    export const readmeSource = (entry) => {
      state.calls.push(entry);
      return state.sourceFor(entry);
    };
  `);
  const docs = await importTypeScriptModule(documentsUrl, {
    "../lib/catalog.ts": catalogModule,
    "../lib/routes.ts": routesModule,
    "./markdown.ts": markdownModule,
    "./readmes.ts": readmesModule,
  });
  const [catalog, acquisition, renderer] = await Promise.all([
    import(catalogModule),
    import(readmesModule),
    import(markdownModule),
  ]);
  acquisition.state.sourceFor = sourceFor;
  return { docs, entries: catalog.entries, acquisition: acquisition.state, renderer: renderer.state };
}

test("entryForKey resolves root and known keys and rejects unknown keys with the exact message", () => {
  assert.strictEqual(entryForKey("readme"), rootEntry);
  assert.strictEqual(entryForKey("chrono"), find("chrono"));
  assert.throws(() => entryForKey("missing"), new Error("Unknown document key: missing"));
});

test("document loading shares same-key work, separates keys, and composes source render and metrics", async () => {
  const pending = new Map<string, (source: string) => void>();
  const calls: string[] = [];
  const first = rootDocumentEntry;
  const second = documentEntry("chrono");
  const fixture = await freshDocuments([first, second], (entry) => {
    calls.push(entry.repository);
    return new Promise((resolve) => pending.set(entry.repository, resolve));
  });
  const root = fixture.docs.loadDocument(fixture.entries[0]);
  const sameRoot = fixture.docs.loadDocument(fixture.entries[0]);
  const chrono = fixture.docs.loadDocument(fixture.entries[1]);

  assert.strictEqual(root, sameRoot);
  assert.notStrictEqual(root, chrono);
  assert.deepEqual(calls, ["", "chrono"]);
  pending.get("")!("\uFEFFé\r\n");
  pending.get("chrono")!("second");
  const [rootDocument, chronoDocument] = await Promise.all([root, chrono]);

  assert.deepEqual(
    {
      key: rootDocument.key,
      source: rootDocument.source,
      html: rootDocument.html,
      bytes: rootDocument.bytes,
      lines: rootDocument.lines,
    },
    {
      key: "readme",
      source: "\uFEFFé\r\n",
      html: '<article data-document="">\uFEFFé\r\n</article>',
      bytes: 7,
      lines: 2,
    },
  );
  assert.equal(chronoDocument.key, "chrono");
  assert.equal(chronoDocument.source, "second");
  assert.deepEqual(fixture.renderer.calls.map(([source, entry]: [string, { repository: string }]) => [source, entry.repository]), [
    ["\uFEFFé\r\n", ""],
    ["second", "chrono"],
  ]);
  assert.deepEqual(calls, ["", "chrono"]);
});

test("document rejection remains the cached promise and loadAll and metrics propagate it", async () => {
  const entry = documentEntry("broken");
  const failure = new Error("source unavailable");
  let acquisitions = 0;
  const fixture = await freshDocuments([rootDocumentEntry, entry], async (current) => {
    acquisitions++;
    if (current.repository === "broken") throw failure;
    return "root source";
  });
  const broken = fixture.docs.loadDocument(fixture.entries[1]);
  assert.strictEqual(fixture.docs.loadDocument(fixture.entries[1]), broken);
  await assert.rejects(broken, (error: unknown) => error === failure);
  await assert.rejects(fixture.docs.loadDocument(fixture.entries[1]), (error: unknown) => error === failure);
  await assert.rejects(fixture.docs.loadAllDocuments(), (error: unknown) => error === failure);
  await assert.rejects(fixture.docs.documentMetrics(), (error: unknown) => error === failure);
  assert.equal(acquisitions, 2);
});

test("loadAllDocuments and documentMetrics preserve controlled inventory order and literal tuples", async () => {
  const fixture = await freshDocuments(
    [rootDocumentEntry, documentEntry("chrono"), documentEntry("nvim")],
    async (entry) => ({
      "": "root",
      chrono: "é\n",
      nvim: "\uFEFFx",
    } as Record<string, string>)[entry.repository],
  );
  const all = await fixture.docs.loadAllDocuments();

  assert.deepEqual(all.map((document: { key: string }) => document.key), ["readme", "chrono", "nvim"]);
  assert.deepEqual(
    all.map((document: { key: string; bytes: number; lines: number }) => [
      document.key,
      document.bytes,
      document.lines,
    ]),
    [
      ["readme", 4, 1],
      ["chrono", 3, 2],
      ["nvim", 4, 1],
    ],
  );
  assert.deepEqual(await fixture.docs.documentMetrics(), {
    readme: [4, 1],
    chrono: [3, 2],
    nvim: [4, 1],
  });
  assert.equal(new Set(all.map((document: { key: string }) => document.key)).size, 3);
});

test("loadAllDocuments and documentMetrics handle empty and singleton inventories", async () => {
  const empty = await freshDocuments([], async () => "unused");
  assert.deepEqual(await empty.docs.loadAllDocuments(), []);
  assert.deepEqual(await empty.docs.documentMetrics(), {});
  assert.equal(empty.acquisition.calls.length, 0);

  const singleton = await freshDocuments([documentEntry("only")], async () => "one");
  const documents = await singleton.docs.loadAllDocuments();
  assert.deepEqual(documents.map((document: { key: string; source: string; bytes: number; lines: number }) => [
    document.key,
    document.source,
    document.bytes,
    document.lines,
  ]), [["only", "one", 3, 1]]);
  assert.deepEqual(await singleton.docs.documentMetrics(), { only: [3, 1] });
  assert.equal(singleton.acquisition.calls.length, 1);
});

test("fragment and raw handlers return exact bodies and content types and propagate load errors", async () => {
  const entry = { repository: "fixture" };
  const document = { html: "<article>rendered</article>", source: "\uFEFFsource\r\n" };
  const stateModule = dataModule(`
    export const state = { calls: [], document: ${JSON.stringify(document)}, failure: null };
    export const documentAssetPaths = () => [{ params: { key: "fixture" }, props: { entry: { repository: "fixture" } } }];
    export const loadDocument = async (target) => {
      state.calls.push(target);
      if (state.failure) throw state.failure;
      return state.document;
    };
  `);
  const fragment = await importTypeScriptModule(
    new URL("../../src/pages/fragments/[key].html.ts", import.meta.url),
    { "../../build/documents.ts": stateModule },
  );
  const raw = await importTypeScriptModule(
    new URL("../../src/pages/raw/[key].md.ts", import.meta.url),
    { "../../build/documents.ts": stateModule },
  );
  const state = (await import(stateModule)).state;
  const htmlResponse = await fragment.GET({ props: { entry } });
  const rawResponse = await raw.GET({ props: { entry } });

  assert.equal(await htmlResponse.text(), "<article>rendered</article>");
  assert.equal(htmlResponse.headers.get("Content-Type"), "text/html; charset=utf-8");
  assert.deepEqual(
    new Uint8Array(await rawResponse.arrayBuffer()),
    new TextEncoder().encode("\uFEFFsource\r\n"),
  );
  assert.equal(rawResponse.headers.get("Content-Type"), "text/markdown; charset=utf-8");
  assert.deepEqual(state.calls, [entry, entry]);

  const failure = new Error("document failed");
  state.failure = failure;
  await assert.rejects(fragment.GET({ props: { entry } }), (error: unknown) => error === failure);
  await assert.rejects(raw.GET({ props: { entry } }), (error: unknown) => error === failure);
});

test("help paths map ordered documents to their exact HTML props and GET only uses supplied props", async () => {
  const stateModule = dataModule(`
    export const state = { calls: 0, bundle: {
      documents: [{ name: "help" }, { name: "commands" }],
      html: { help: "<h1>Help</h1>", commands: "<h1>Commands</h1>" },
    }, failure: null };
    export async function loadHelp() {
      state.calls++;
      if (state.failure) throw state.failure;
      return state.bundle;
    }
  `);
  const endpoint = await importTypeScriptModule(
    new URL("../../src/pages/help-fragments/[page].html.ts", import.meta.url),
    { "../../build/help.ts": stateModule },
  );
  const state = (await import(stateModule)).state;
  assert.deepEqual(await endpoint.getStaticPaths(), [
    { params: { page: "help" }, props: { html: "<h1>Help</h1>" } },
    { params: { page: "commands" }, props: { html: "<h1>Commands</h1>" } },
  ]);
  assert.equal(state.calls, 1);

  const beforeGet = state.calls;
  const response = endpoint.GET({ props: { html: "<p>provided only</p>" } });
  assert.equal(await response.text(), "<p>provided only</p>");
  assert.equal(response.headers.get("Content-Type"), "text/html; charset=utf-8");
  assert.equal(state.calls, beforeGet);

  state.bundle = { documents: [{ name: "only" }], html: { only: "<p>Only</p>" } };
  assert.deepEqual(await endpoint.getStaticPaths(), [
    { params: { page: "only" }, props: { html: "<p>Only</p>" } },
  ]);
  state.bundle = { documents: [], html: {} };
  assert.deepEqual(await endpoint.getStaticPaths(), []);

  const failure = new Error("help acquisition failed");
  state.failure = failure;
  await assert.rejects(endpoint.getStaticPaths(), (error: unknown) => error === failure);
});
