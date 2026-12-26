import { createHash } from "node:crypto";

const EXCERPT = 500;
const PAGE_TYPES = new Set(["text/html", "application/xhtml+xml", "text/plain", ""]);
const HIDDEN = /<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi;
const FILE_LINK = /href\s*=\s*["']([^"']+\.(?:pdf|docx?)(?:\?[^"']*)?)["']/gi;

const sha = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** The words a person sees, plus the rule files the page links to, so a new rule book behind the same words still counts as a change. */
export function pageWords(html: string): { text: string; files: string[] } {
  const files = [...new Set([...html.matchAll(FILE_LINK)].map((m) => m[1] ?? ""))].sort();
  const text = html.replace(HIDDEN, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { text, files };
}

/** The database refuses a zero byte and half an emoji, which a cut can leave behind. */
const storable = (s: string) => s.replace(/\0/g, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");

export function fingerprint(type: string, bytes: Uint8Array): { hash: string; excerpt: string } {
  if (!PAGE_TYPES.has(type)) return { hash: sha(bytes), excerpt: type };
  const { text, files } = pageWords(new TextDecoder().decode(bytes));
  return { hash: sha([text, ...files].join("\n")), excerpt: storable(text.slice(0, EXCERPT)) };
}
