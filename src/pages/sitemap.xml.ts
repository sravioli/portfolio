import type { APIRoute } from "astro";
import { loadHelp } from "../build/help.ts";
import { allEntries, isRoot } from "../lib/catalog.ts";
import { documentUrl, helpPageUrl, siteUrl } from "../lib/routes.ts";

const escapeXml = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export const GET: APIRoute = async ({ site }) => {
  const help = await loadHelp();
  const paths = [
    siteUrl(""),
    siteUrl("contact/"),
    ...allEntries().filter((entry) => !isRoot(entry)).map(documentUrl),
    ...help.documents.map((document) => helpPageUrl(document.name)),
  ];
  const location = (path: string) => escapeXml(new URL(path, site).href);
  const body =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
    paths.map((path) => `<url><loc>${location(path)}</loc></url>`).join("") +
    `</urlset>`;

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
