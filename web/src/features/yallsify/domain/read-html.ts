// Takes the words out of an old web page. One pass over the page, no patterns that can run long on a bad page.
import { MAX, type Block } from "./site.ts";

export type OldPage = { parts: Block[]; phone: string | null; email: string | null };
/** Left out with everything inside them: code, menus and forms. */
const RAW = new Set(["script", "style", "noscript", "template", "svg", "textarea", "iframe", "head"]);
const SKIP = new Set(["nav", "form", "footer", "button", "select"]);
const HEADINGS = new Set(["h1", "h2", "h3"]);
const LINES = new Set(["p", "div", "br", "li", "tr", "section", "article", "ul", "ol", "table", "h4", "h5", "h6", "blockquote", "header", "main", "dd", "dt"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", frac12: "½", eacute: "é" };
const HEX = 16, TEN = 10, CODE_MAX = 0x10ffff;

function entity(all: string, name: string): string {
  if (!name.startsWith("#")) return (Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : null) ?? all;
  const hex = name[1] === "x" || name[1] === "X", code = parseInt(name.slice(hex ? 2 : 1), hex ? HEX : TEN);
  return code > 0 && code <= CODE_MAX ? String.fromCodePoint(code) : "";
}
const decode = (s: string): string => s.replace(/&(#[xX]?[0-9a-fA-F]{1,7}|[a-zA-Z0-9]{2,8});/g, entity);
const line = (s: string): string => decode(s).replace(/\s+/g, " ").trim();
const href = (tag: string, kind: string): string | null => {
  const at = tag.toLowerCase().indexOf(`${kind}:`);
  return at < 0 ? null : decode(tag.slice(at + kind.length + 1).split(/["'?>\s]/, 1)[0] ?? "") || null;
};

/** Headings become the headings of parts, and the words under each become its body. Parts without words are left out. */
export function readHtml(html: string, max: number): OldPage {
  // Plain letters only, so every place in the copy is the same place in the page.
  const small = html.replace(/[A-Z]+/g, (s) => s.toLowerCase()), found: { title: string; lines: string[] }[] = [{ title: "", lines: [] }];
  let at = 0, skipping = 0, title: string | null = null, now = "", phone: string | null = null, email: string | null = null;
  const part = () => found[found.length - 1]!;
  const flush = () => { const said = line(now); if (said && title === null) part().lines.push(said); now = ""; };
  while (at < html.length) {
    const open = html.indexOf("<", at), stop = open < 0 ? html.length : open;
    if (!skipping) { const words = html.slice(at, stop); if (title === null) now += words; else title += words; }
    if (open < 0) break;
    if (html.startsWith("<!--", open)) { const end = html.indexOf("-->", open); if (end < 0) break; at = end + "-->".length; continue; }
    const close = html.indexOf(">", open);
    if (close < 0) break;
    const tag = html.slice(open + 1, close), shut = tag.startsWith("/"), name = (/^\/?([a-z][a-z0-9]*)/i.exec(tag)?.[1] ?? "").toLowerCase();
    at = close + 1;
    if (RAW.has(name) && !shut) { const end = tag.endsWith("/") ? at : small.indexOf(`</${name}`, at); if (end < 0) break; at = end; continue; }
    if (SKIP.has(name)) skipping = Math.max(0, skipping + (shut ? -1 : 1));
    if (name === "a" && !shut) { phone ??= href(tag, "tel"); email ??= href(tag, "mailto"); }
    if (skipping) continue;
    if (HEADINGS.has(name)) {
      if (!shut) { flush(); title = ""; }
      else if (title !== null) { found.push({ title: line(title).slice(0, MAX.blockTitle), lines: [] }); title = null; }
    } else if (LINES.has(name)) { if (title === null) flush(); else title += " "; }
  }
  flush();
  const parts = found.map((p) => ({ title: p.title, body: p.lines.filter((l, i) => l !== p.lines[i - 1]).join("\n").slice(0, MAX.blockBody).trim() })).filter((p) => p.body);
  return { parts: parts.slice(0, max), phone, email: email && email.length <= MAX.email ? email : null };
}
