import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { dataModule, importTypeScriptModule } from "./helpers/isolated-typescript.mjs";

const root = {
  name: "sravioli",
  repository: "",
  description: "Root",
  readmePath: "README.md",
  children: [],
  isProjectFile: false,
  isReadmeLocal: true,
};
const local = {
  name: "nvim",
  repository: "nvim",
  description: "Local document",
  readmePath: null,
  children: [],
  isProjectFile: false,
  isReadmeLocal: true,
};
const noReadme = {
  name: "No README",
  repository: "no-readme",
  description: "No published document",
  readmePath: null,
  children: [],
  isProjectFile: false,
  isReadmeLocal: false,
};
const kanagawa = {
  name: "kanagawa.wz",
  repository: "kanagawa.wz",
  source: { owner: "kanagawa-community", repository: "wezterm" },
  description: "Kanagawa themes for WezTerm",
  readmePath: "README.md",
  children: [],
  isProjectFile: true,
  isReadmeLocal: false,
};
const plugins = {
  name: "WezTerm plugins",
  repository: "wezterm-plugins",
  description: "Plugin index",
  readmePath: null,
  children: [
    { name: "Alpha.wz", repository: "alpha", description: "Catalog alpha", readmePath: "README.md", children: [], isProjectFile: true, isReadmeLocal: false },
    { name: "Alpha copy.wz", repository: "ALPHA", description: "Duplicate fallback", readmePath: "README.md", children: [], isProjectFile: true, isReadmeLocal: false },
    { name: "Beta.wz", repository: "beta", description: "Catalog beta", readmePath: "README.md", children: [], isProjectFile: true, isReadmeLocal: false },
    { name: "Gamma.wz", repository: "gamma", description: "Catalog gamma", readmePath: "README.md", children: [], isProjectFile: true, isReadmeLocal: false },
  ],
  isProjectFile: false,
  isReadmeLocal: true,
};
const entries = [root, local, noReadme, plugins, ...plugins.children];
const entriesSource = JSON.stringify(entries);
const catalogModule = dataModule(`
  const entries = ${entriesSource};
  export const rootEntry = entries[0];
  export const allEntries = () => entries;
  export const find = (repository) => entries.find((entry) => entry.repository.toLowerCase() === repository.toLowerCase()) ?? null;
  export const hasReadme = (entry) => entry.readmePath !== null || entry.isReadmeLocal;
  export const isRoot = (entry) => entry.repository.length === 0;
`);
const fakeFsSource = `
  export const state = {
    readCalls: [], mkdirCalls: [], writeCalls: [],
    read: async () => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); },
    makeDirectory: async () => {},
    write: async () => {},
  };
  export async function readFile(...args) {
    state.readCalls.push(args);
    return state.read(...args);
  }
  export async function mkdir(...args) {
    state.mkdirCalls.push(args);
    return state.makeDirectory(...args);
  }
  export async function writeFile(...args) {
    state.writeCalls.push(args);
    return state.write(...args);
  }
`;
const urlsModule = dataModule(`
  export const rawFileUrl = (repository, file, owner) => \`https://raw.test/\${owner ? owner + "/" : ""}\${repository}/\${file}\`;
  export const repositoryUrl = (repository) => \`https://github.test/\${repository}\`;
  export const REPOSITORIES_API_URL = "https://api.test/repos";
`);
const formatModule = dataModule(`
  export const stripBom = (source) => source.charCodeAt(0) === 0xfeff ? source.slice(1) : source;
`);
const readmesUrl = new URL("../../src/build/readmes.ts", import.meta.url);
const envNames = [
  "PORTFOLIO_README_DIR",
  "PORTFOLIO_README_CACHE_DIR",
  "PORTFOLIO_REQUIRE_LIVE_READMES",
  "GITHUB_TOKEN",
] as const;

async function freshReadmes() {
  const fakeFsModule = dataModule(fakeFsSource);
  const readmes = await importTypeScriptModule(readmesUrl, {
    "node:fs/promises": fakeFsModule,
    "../lib/catalog.ts": catalogModule,
    "../lib/github-urls.ts": urlsModule,
    "../lib/format.ts": formatModule,
  });
  return { readmes, fs: await import(fakeFsModule) };
}

function setEnvironment(changes: Partial<Record<(typeof envNames)[number], string | undefined>>) {
  const previous = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
  for (const name of envNames) {
    const value = changes[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  return () => {
    for (const name of envNames) {
      const value = previous[name];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

const response = (body: string, status = 200): Response =>
  ({ ok: status >= 200 && status < 300, status, text: async () => body }) as Response;

test("local path and no-README contracts avoid fetches and preserve root content", async (t) => {
  const restore = setEnvironment({});
  try {
    const { readmes } = await freshReadmes();
    let fetches = 0;
    t.mock.method(globalThis, "fetch", async () => {
      fetches++;
      return response("unexpected");
    });

    assert.equal(
      readmes.localDocumentPath("nvim.md"),
      path.join(process.cwd(), "src", "documents", "nvim.md"),
    );
    assert.equal(await readmes.readmeSource(root), readmes.ROOT_README_SOURCE);
    assert.equal(await readmes.readmeSource(noReadme), readmes.NO_README_SOURCE);
    assert.equal(fetches, 0);
  } finally {
    restore();
  }
});

test("README fixtures take precedence over fetch and strip one leading BOM", async (t) => {
  const restore = setEnvironment({ PORTFOLIO_README_DIR: "fixture-root" });
  try {
    const { readmes, fs } = await freshReadmes();
    fs.state.read = async () => "\uFEFF\uFEFFfixture\r\n";
    let fetches = 0;
    t.mock.method(globalThis, "fetch", async () => {
      fetches++;
      return response("network source");
    });

    assert.equal(await readmes.readmeSource(entries[3].children[0]), "\uFEFFfixture\r\n");
    assert.deepEqual(fs.state.readCalls, [[path.join("fixture-root", "alpha.md"), "utf8"]]);
    assert.equal(fetches, 0);
  } finally {
    restore();
  }
});

test("moved README fetches from its configured community repository", async (t) => {
  const restore = setEnvironment({});
  try {
    const { readmes } = await freshReadmes();
    let requestedUrl = "";
    t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return response("# Kanagawa\n");
    });

    assert.equal(await readmes.readmeSource(kanagawa), "# Kanagawa\n");
    assert.equal(
      requestedUrl,
      "https://raw.test/kanagawa-community/wezterm/README.md",
    );
  } finally {
    restore();
  }
});

test("uncached fetch failures preserve the original error and HTTP failures report status", async (t) => {
  const restore = setEnvironment({});
  try {
    const network = await freshReadmes();
    const fetchError = new Error("offline");
    let responseMode: "network" | "http" = "network";
    t.mock.method(globalThis, "fetch", async () => {
      if (responseMode === "network") throw fetchError;
      return response("ignored", 503);
    });
    await assert.rejects(network.readmes.readmeSource(entries[4]), (error: unknown) => error === fetchError);
    assert.equal(network.fs.state.readCalls.length, 0);

    const http = await freshReadmes();
    responseMode = "http";
    await assert.rejects(
      http.readmes.readmeSource(entries[4]),
      new Error("GET https://raw.test/alpha/README.md failed: HTTP 503"),
    );
  } finally {
    restore();
  }
});

test("only exact live-only true bypasses a stale cache after fetch failure", async (t) => {
  const fetchError = new Error("network unavailable");
  t.mock.method(globalThis, "fetch", async () => {
    throw fetchError;
  });
  t.mock.method(console, "warn", () => {});
  for (const liveOnly of [undefined, "false", "TRUE", "true"]) {
    const restore = setEnvironment({
      PORTFOLIO_README_CACHE_DIR: "cache-root",
      PORTFOLIO_REQUIRE_LIVE_READMES: liveOnly,
    });
    try {
      const { readmes, fs } = await freshReadmes();
      fs.state.read = async () => "\uFEFFcached source";

      if (liveOnly === "true")
        await assert.rejects(readmes.readmeSource(entries[4]), (error: unknown) => error === fetchError);
      else {
        assert.equal(await readmes.readmeSource(entries[4]), "cached source");
        assert.equal(fs.state.readCalls.length, 1);
        assert.deepEqual(fs.state.readCalls[0], [path.join("cache-root", "alpha.md"), "utf8"]);
      }
    } finally {
      restore();
    }
  }
});

test("a missing cache preserves fetch failure identity while unreadable cache aggregates both errors", async (t) => {
  const restore = setEnvironment({ PORTFOLIO_README_CACHE_DIR: "cache-root" });
  try {
    const absent = await freshReadmes();
    const fetchError = new Error("fetch failed");
    const cacheError = Object.assign(new Error("permission denied"), { code: "EACCES" });
    t.mock.method(globalThis, "fetch", async () => {
      throw fetchError;
    });
    absent.fs.state.read = async () => {
      throw Object.assign(new Error("missing cache"), { code: "ENOENT" });
    };
    await assert.rejects(absent.readmes.readmeSource(entries[4]), (error: unknown) => error === fetchError);

    const unreadableModule = await freshReadmes();
    unreadableModule.fs.state.read = async () => {
      throw cacheError;
    };
    await assert.rejects(unreadableModule.readmes.readmeSource(entries[4]), (error: unknown) => {
      assert.ok(error instanceof AggregateError);
      assert.deepEqual(error.errors, [fetchError, cacheError]);
      return true;
    });
  } finally {
    restore();
  }
});

test("README cache directory and write failures warn but retain fresh content", async (t) => {
  const warnings: string[] = [];
  t.mock.method(globalThis, "fetch", async () => response("\uFEFFfresh source"));
  t.mock.method(console, "warn", (message: unknown) => warnings.push(String(message)));
  for (const failure of ["mkdir", "write"] as const) {
    const restore = setEnvironment({ PORTFOLIO_README_CACHE_DIR: "cache-root" });
    try {
      const { readmes, fs } = await freshReadmes();
      warnings.length = 0;
      const cacheError = new Error(`${failure} denied`);
      if (failure === "mkdir")
        fs.state.makeDirectory = async () => {
          throw cacheError;
        };
      else
        fs.state.write = async () => {
          throw cacheError;
        };

      assert.equal(await readmes.readmeSource(entries[4]), "fresh source");
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], new RegExp(`unable to cache README.*${failure} denied`));
      assert.equal(fs.state.mkdirCalls.length, 1);
      assert.equal(fs.state.writeCalls.length, failure === "mkdir" ? 0 : 1);
    } finally {
      restore();
    }
  }
});

test("plugin descriptions use one request, first case-insensitive match, and per-entry fallbacks", async (t) => {
  const restore = setEnvironment({
    PORTFOLIO_README_DIR: "fixtures",
    GITHUB_TOKEN: "dummy-test-token",
  });
  try {
    const { readmes } = await freshReadmes();
    const requests: { url: string; headers: HeadersInit | undefined }[] = [];
    t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(input), headers: init?.headers });
      return response(JSON.stringify([
        { name: "alpha", description: "Remote alpha" },
        { name: "ALPHA", description: "ignored duplicate" },
        { name: "beta", description: null },
      ]));
    });

    assert.equal(
      await readmes.readmeSource(plugins),
      [
        "# WezTerm plugins",
        "",
        "A collection of small, composable plugins for WezTerm.",
        "",
        "- [Alpha.wz](https://github.test/alpha) — Remote alpha",
        "- [Alpha copy.wz](https://github.test/ALPHA) — Remote alpha",
        "- [Beta.wz](https://github.test/beta) — Catalog beta",
        "- [Gamma.wz](https://github.test/gamma) — Catalog gamma",
        "",
      ].join("\n"),
    );
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, "https://api.test/repos");
    assert.deepEqual(requests[0].headers, {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer dummy-test-token",
    });
  } finally {
    restore();
  }
});

test("fixture plugin descriptions stay offline when no token is configured", async (t) => {
  const restore = setEnvironment({ PORTFOLIO_README_DIR: "fixtures" });
  try {
    const { readmes } = await freshReadmes();
    let fetches = 0;
    t.mock.method(globalThis, "fetch", async () => {
      fetches++;
      return response("[]");
    });

    const source = await readmes.readmeSource(plugins);
    assert.match(source, /Alpha\.wz\].*Catalog alpha/);
    assert.match(source, /Beta\.wz\].*Catalog beta/);
    assert.equal(fetches, 0);
  } finally {
    restore();
  }
});

test("invalid metadata JSON, HTTP errors, and rejected metadata requests fall back without partial results", async (t) => {
  let currentFailure: "json" | "http" | "network" = "json";
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async () => {
    if (currentFailure === "network") throw new Error("API unavailable");
    if (currentFailure === "http") return response("denied", 403);
    return response('[{"name":"alpha","description":"partial"},{"name":');
  });
  for (const mode of ["json", "http", "network"] as const) {
    currentFailure = mode;
    const restore = setEnvironment({ PORTFOLIO_README_DIR: "fixtures", GITHUB_TOKEN: "dummy-test-token" });
    try {
      const { readmes } = await freshReadmes();

      const source = await readmes.readmeSource(plugins);
      assert.match(source, /Alpha\.wz\].*Catalog alpha/);
      assert.match(source, /Alpha copy\.wz\].*Duplicate fallback/);
      assert.match(source, /Beta\.wz\].*Catalog beta/);
      assert.match(source, /Gamma\.wz\].*Catalog gamma/);
      assert.doesNotMatch(source, /partial/);
    } finally {
      restore();
    }
  }
});

test("local nvim source reads the site document path and strips exactly one BOM without fetching", async (t) => {
  const restore = setEnvironment({ PORTFOLIO_README_DIR: "unused-fixtures" });
  try {
    const { readmes, fs } = await freshReadmes();
    fs.state.read = async () => "\uFEFF\uFEFF# Local Neovim\r\nconfig\n";
    let fetches = 0;
    t.mock.method(globalThis, "fetch", async () => {
      fetches++;
      return response("unexpected network source");
    });

    assert.equal(await readmes.readmeSource(local), "\uFEFF# Local Neovim\r\nconfig\n");
    assert.deepEqual(fs.state.readCalls, [
      [path.join(process.cwd(), "src", "documents", "nvim.md"), "utf8"],
    ]);
    assert.equal(fetches, 0);
    assert.deepEqual(fs.state.mkdirCalls, []);
    assert.deepEqual(fs.state.writeCalls, []);
  } finally {
    restore();
  }
});
