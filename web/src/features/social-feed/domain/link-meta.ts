import { CAP_CARD_SITE, CAP_CARD_TEXT, CAP_CARD_TITLE, CAP_URL } from "../config/caps.ts";

// Link preview helpers (pure, unit tested in tests/unit/social-link-meta.test.mjs). The server's link reader fetches;
// this only finds links in a post and reads a page's preview tags.
export type LinkMeta = { title: string | null; description: string | null; image: string | null; site: string | null };

const URL_RE = /https:\/\/[^\s<>"'`]+/gi;
const TRAILING = /[).,!?;:\]}]+$/;

// https links in a post, in order, without repeats, trailing punctuation trimmed. http links stay plain text.
export function extractUrls(body: string, max: number): string[] {
  const out: string[] = [];
  if (max <= 0) return out;
  for (const m of body.matchAll(URL_RE)) {
    const u = normalizeUrl(m[0].replace(TRAILING, ""));
    if (u && !out.includes(u)) out.push(u);
    if (out.length >= max) break;
  }
  return out;
}

export function normalizeUrl(raw: string): string | null {
  if (raw.length > CAP_URL) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    u.hash = "";
    return u.toString();
  } catch { return null; }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, k: string) => ENTITIES[k] ?? "");
const clean = (s: string | undefined, cap: number) => {
  const v = s ? decode(s).replace(/\s+/g, " ").trim().slice(0, cap) : "";
  return v || null;
};

function metaContent(html: string, names: string[]): string | undefined {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    if (key && names.includes(key)) {
      const content = /\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
      if (content) return content;
    }
  }
  return undefined;
}

// Reads og:/twitter: tags, then <title>. A picture must be an https address (relative ones are resolved).
export function parseMeta(html: string, pageUrl: string): LinkMeta {
  const title = clean(metaContent(html, ["og:title", "twitter:title"]) ?? /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1], CAP_CARD_TITLE);
  const description = clean(metaContent(html, ["og:description", "twitter:description", "description"]), CAP_CARD_TEXT);
  const site = clean(metaContent(html, ["og:site_name"]), CAP_CARD_SITE) ?? new URL(pageUrl).hostname.replace(/^www\./, "");
  const rawImage = metaContent(html, ["og:image", "og:image:url", "twitter:image"]);
  let image: string | null = null;
  if (rawImage) {
    try { image = normalizeUrl(new URL(decode(rawImage), pageUrl).toString()); } catch { image = null; }
  }
  return { title, description, image, site };
}
