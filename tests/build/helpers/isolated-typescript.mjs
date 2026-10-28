import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";

let nextModuleId = 0;

export function dataModule(source) {
  const isolatedSource = `${source}\n//# isolated-module-${nextModuleId++}`;
  return `data:text/javascript;base64,${Buffer.from(isolatedSource).toString("base64")}`;
}

export async function importTypeScriptModule(url, overrides = {}) {
  const source = await readFile(url, "utf8");
  const outputText = stripTypeScriptTypes(source, { mode: "strip", sourceUrl: url.href });
  const rewritten = outputText.replace(
    /(\bfrom\s+)(["'])([^"']+)\2/g,
    (_, prefix, _quote, specifier) =>
      prefix + JSON.stringify(overrides[specifier] ?? new URL(specifier, url).href),
  );
  return import(dataModule(rewritten));
}
