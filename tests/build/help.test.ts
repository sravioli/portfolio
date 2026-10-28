import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { dataModule, importTypeScriptModule } from "./helpers/isolated-typescript.mjs";

const fakeFsSource = `
  export const state = {
    directoryCalls: [], readCalls: [],
    list: async () => ["z.txt", "ignore.md", "a.txt", "help.txt"],
    read: async (file) => file,
  };
  export async function readdir(...args) {
    state.directoryCalls.push(args);
    return state.list(...args);
  }
  export async function readFile(...args) {
    state.readCalls.push(args);
    return state.read(...args);
  }
`;
const helpUrl = new URL("../../src/build/help.ts", import.meta.url);
const sources = new Map([
  ["a.txt", "*a.txt*  Alpha\nAlpha body.\n"],
  ["help.txt", "*help.txt*  Help index\nINDEX\n=====\n\nIndex.\n"],
  ["z.txt", "*z.txt*  Zed\n"],
]);

async function freshHelp() {
  const fsModule = dataModule(fakeFsSource);
  const loader = await importTypeScriptModule(helpUrl, {
    "node:fs/promises": fsModule,
  });
  return { loader, fs: await import(fsModule) };
}

test("help loading filters and sorts text files, renders exact content, and shares concurrent acquisition", async () => {
  const { loader, fs } = await freshHelp();
  fs.state.read = async (file: string) => {
    const name = path.basename(String(file));
    const source = sources.get(name);
    assert.ok(source, `unexpected help read ${name}`);
    return source;
  };
  let releaseDirectory!: (files: string[]) => void;
  fs.state.list = () =>
    new Promise((resolve) => {
      releaseDirectory = resolve;
    });

  const first = loader.loadHelp();
  const concurrent = loader.loadHelp();
  assert.strictEqual(concurrent, first);
  assert.equal(fs.state.directoryCalls.length, 1);
  releaseDirectory(["z.txt", "ignore.md", "a.txt", "help.txt"]);
  const bundle = await first;

  assert.deepEqual(bundle.documents.map((document: { name: string; title: string }) => [document.name, document.title]), [
    ["a", "Alpha"],
    ["help", "Help index"],
    ["z", "Zed"],
  ]);
  assert.deepEqual(
    fs.state.readCalls.map((args: unknown[]) => args[0]),
    ["a.txt", "help.txt", "z.txt"].map((name) => path.join(process.cwd(), "src", "help", name)),
  );
  assert.equal(bundle.html.a,
    '<article class="help-content" data-help-page="a" data-total-lines="2" data-bytes="27">' +
    '<h1 class="help-title"><span class="help-tag" id="help-a.txt">a.txt</span><span>Alpha</span></h1>' +
    "<p>Alpha body.</p></article>",
  );
  assert.equal(fs.state.directoryCalls.length, 1);
  assert.equal(fs.state.readCalls.length, 3);
});

test("help read failures propagate unchanged and remain cached", async () => {
  const { loader, fs } = await freshHelp();
  fs.state.list = async () => ["help.txt"];
  const readError = new Error("help read denied");
  fs.state.read = async () => {
    throw readError;
  };

  const first = loader.loadHelp();
  const second = loader.loadHelp();
  assert.strictEqual(second, first);
  await assert.rejects(first, (error: unknown) => error === readError);
  await assert.rejects(loader.loadHelp(), (error: unknown) => error === readError);
  assert.equal(fs.state.directoryCalls.length, 1);
  assert.equal(fs.state.readCalls.length, 1);
});

test("invalid help source propagates actual bundle validation and stays cached", async () => {
  const { loader, fs } = await freshHelp();
  fs.state.list = async () => ["help.txt"];
  fs.state.read = async () => "not a Vim help title\n";

  const first = loader.loadHelp();
  await assert.rejects(first, /help\.txt: the first line must be "\*help\.txt\*  Title"/);
  assert.strictEqual(loader.loadHelp(), first);
  await assert.rejects(loader.loadHelp(), /help\.txt: the first line must be "\*help\.txt\*  Title"/);
  assert.equal(fs.state.directoryCalls.length, 1);
  assert.equal(fs.state.readCalls.length, 1);
});
