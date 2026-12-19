// Split post text into plain parts and #tags (same rule as the database trigger: a # not glued to a word).
export type TagPart = { text: string; tag?: string };
const RE = /(^|[^A-Za-z0-9_&])#([A-Za-z0-9_]{1,60})/g;

export function splitTags(text: string): TagPart[] {
  const out: TagPart[] = [];
  let last = 0;
  for (const m of text.matchAll(RE)) {
    const at = (m.index ?? 0) + (m[1] ?? "").length;
    if (at > last) out.push({ text: text.slice(last, at) });
    const word = m[2] ?? "";
    out.push({ text: `#${word}`, tag: word.toLowerCase() });
    last = at + word.length + 1;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
export const cleanTag = (t: string) => t.trim().replace(/^#/, "").toLowerCase();
export const isTag = (t: string) => /^[a-z0-9_]{1,60}$/.test(t);
