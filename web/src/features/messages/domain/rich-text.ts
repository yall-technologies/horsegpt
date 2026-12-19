// Rich text in messages: *bold*, _italic_, ~strike~ and `code`, the same marks phones' chat apps use. Pure parsing;
// the bubble turns each piece into an element (never raw HTML).
export type Piece = { kind: "text" | "bold" | "italic" | "strike" | "code"; text: string };

const MARK: Record<string, Piece["kind"]> = { "*": "bold", _: "italic", "~": "strike", "`": "code" };
const RE = /([*_~`])(?=\S)([^\n]*?\S)\1/g;

export const hasMarks = (text: string) => new RegExp(RE.source).test(text);

export function pieces(text: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const m of text.matchAll(RE)) {
    const i = m.index ?? 0;
    if (i > at) out.push({ kind: "text", text: text.slice(at, i) });
    out.push({ kind: MARK[m[1] ?? "*"] ?? "text", text: m[2] ?? "" });
    at = i + m[0].length;
  }
  if (at < text.length) out.push({ kind: "text", text: text.slice(at) });
  return out;
}
