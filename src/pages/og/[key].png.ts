import type { APIRoute } from "astro";
import sharp from "sharp";
import { allEntries, isRoot } from "../../lib/catalog.ts";
import { documentKey } from "../../lib/routes.ts";

interface SocialCard {
  key: string;
  title: string;
  description: string;
  label: string;
}

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const wrap = (value: string, width = 56): string[] => {
  const lines: string[] = [];
  for (const word of value.split(/\s+/)) {
    const line = lines.at(-1);
    if (line === undefined || `${line} ${word}`.length > width) lines.push(word);
    else lines[lines.length - 1] = `${line} ${word}`;
  }
  return lines.slice(0, 2);
};

const cards: SocialCard[] = [
  {
    key: "home",
    title: "Simone Fidanza",
    description: "Reliable software and developer tools.",
    label: ".NET · Rust · Lua",
  },
  ...allEntries().filter((entry) => !isRoot(entry)).map((entry) => ({
    key: documentKey(entry),
    title: entry.name,
    description: entry.description,
    label: "Selected work",
  })),
];

export function getStaticPaths() {
  return cards.map((card) => ({ params: { key: card.key }, props: card }));
}

export const GET: APIRoute = async ({ props }) => {
  const card = props as SocialCard;
  const title = escapeXml(card.title);
  const description = escapeXml(card.description);
  const label = escapeXml(card.label);
  const descriptionLines = wrap(card.description)
    .map((line) => escapeXml(line))
    .map((line, index) => `<tspan x="82" dy="${index === 0 ? 0 : 42}">${line}</tspan>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title description">
  <title id="title">${title}</title>
  <desc id="description">${description}</desc>
  <rect width="1200" height="630" fill="#1f1f28"/>
  <rect x="52" y="52" width="1096" height="526" rx="3" fill="#16161d" stroke="#54546d" stroke-width="2"/>
  <rect x="52" y="52" width="1096" height="48" fill="#2a2a37"/>
  <circle cx="82" cy="76" r="7" fill="#e46876"/>
  <circle cx="106" cy="76" r="7" fill="#e6c384"/>
  <circle cx="130" cy="76" r="7" fill="#98bb6c"/>
  <text x="82" y="170" fill="#957fb8" font-family="monospace" font-size="24" font-weight="700">${label}</text>
  <text x="82" y="260" fill="#dcd7ba" font-family="monospace" font-size="72" font-weight="700">${title}</text>
  <text x="82" y="325" fill="#7e9cd8" font-family="monospace" font-size="30">${descriptionLines}</text>
  <line x1="82" y1="405" x2="1118" y2="405" stroke="#54546d"/>
  <text x="82" y="472" fill="#c8c093" font-family="monospace" font-size="28">sravio.li</text>
  <text x="1118" y="472" fill="#98bb6c" font-family="monospace" font-size="24" text-anchor="end">software engineering portfolio</text>
</svg>`;

  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
};
