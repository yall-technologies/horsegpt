// The only formatting help articles have: paragraphs, "- " lists, **bold** and [links](/somewhere).
// It returns plain data for React to draw, so nothing in an article can ever run.
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; parts: Inline[] }
  | { kind: "link"; href: string; text: string };
export type Block = { kind: "text"; parts: Inline[] } | { kind: "list"; items: Inline[][] };

// A path on this site (not "//somewhere-else"), a secure web address, or an email address.
export const safeHref = (href: string) => /^\/(?![/\\])/.test(href) || /^(https:\/\/|mailto:)/i.test(href);

const MARK = /\*\*(.+?)\*\*|\[([^\]]*)\]\(((?:[^()]|\([^()]*\))*)\)/g;

function inline(line: string): Inline[] {
  const out: Inline[] = [];
  const text = (t: string) => { if (t) out.push({ kind: "text", text: t }); };
  let last = 0;
  for (const m of line.matchAll(MARK)) {
    text(line.slice(last, m.index));
    const [whole, bold, label = "", href = ""] = m;
    if (bold !== undefined) out.push({ kind: "bold", parts: inline(bold) });
    else if (safeHref(href.trim())) out.push({ kind: "link", href: href.trim(), text: label });
    else text(label);
    last = m.index + whole.length;
  }
  text(line.slice(last));
  return out;
}

export function parseHelp(body: string): Block[] {
  const blocks: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, "\n").split(/\n\s*\n/)) {
    let words: string[] = [];
    let items: Inline[][] = [];
    const flushWords = () => { if (words.length) blocks.push({ kind: "text", parts: inline(words.join(" ")) }); words = []; };
    const flushItems = () => { if (items.length) blocks.push({ kind: "list", items }); items = []; };
    for (const line of chunk.split("\n").map((l) => l.trim()).filter(Boolean)) {
      if (line.startsWith("- ")) { flushWords(); items.push(inline(line.slice("- ".length).trim())); }
      else { flushItems(); words.push(line); }
    }
    flushWords();
    flushItems();
  }
  return blocks;
}

const flat = (parts: Inline[]): string => parts.map((p) => (p.kind === "bold" ? flat(p.parts) : p.text)).join("");

const joined = (body: string, say: (parts: Inline[]) => string) =>
  parseHelp(body).map((b) => (b.kind === "list" ? b.items.map(say).join(" ") : say(b.parts))).join(" ");

/** The words alone, for search. */
export const helpWords = (body: string) => joined(body, flat);

const flatWithPaths = (parts: Inline[]): string => parts.map((p) =>
  p.kind === "bold" ? flatWithPaths(p.parts) : p.kind === "link" && p.href.startsWith("/") ? `${p.text} (${p.href})` : p.text).join("");

/** The words with each screen's address after its link, so the AI can name the right screen. */
export const articleForAi = (body: string) => joined(body, flatWithPaths);
