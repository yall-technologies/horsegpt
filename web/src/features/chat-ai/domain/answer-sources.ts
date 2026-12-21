import { MARKER } from "./answer-format";
import type { Source } from "@core/ui/source";

// Makes the sources under an answer and the [n] markers in its text agree, whatever the server sent:
// the same address is listed once, and the numbers run 1..n in the order the text first cites them
// (sources the text never cites follow, in their own order). Markers that point at no source are dropped.
export function tidySources(text: string, sources: Source[]): { text: string; sources: Source[] } {
  if (sources.length === 0) return { text, sources };
  // One entry per address; later copies point at the first one.
  const first = new Map<string, Source>();
  const alias = new Map<number, Source>();
  for (const s of sources) {
    const key = s.href.trim();
    if (!first.has(key)) first.set(key, s);
    if (!alias.has(s.id)) alias.set(s.id, first.get(key)!);
  }
  const unique = [...first.values()];
  const order: Source[] = [];
  const seen = new Set<Source>();
  const take = (s: Source) => { if (!seen.has(s)) { seen.add(s); order.push(s); } };
  for (const m of text.matchAll(MARKER)) for (const n of (m[1] ?? "").split(",")) { const s = alias.get(Number(n.trim())); if (s) take(s); }
  unique.forEach(take);
  const num = new Map(order.map((s, i) => [s, i + 1]));
  const out = text.replace(MARKER, (_, ids: string) => {
    const mapped = [...new Set(ids.split(",").map((n) => alias.get(Number(n.trim()))).filter((s): s is Source => !!s).map((s) => num.get(s)!))].sort((a, b) => a - b);
    return mapped.length ? `[${mapped.join(", ")}]` : "";
  });
  return { text: out, sources: order.map((s, i) => ({ ...s, id: i + 1 })) };
}

// Members only ever see HorseGPT's own two names, never the outside model's id.
export function answerLabel(m: { model?: string | null; modelLabel?: string | null }): string | null {
  const backup = m.modelLabel?.includes("Answered by backup model") ? " · Answered by backup model" : "";
  if (m.modelLabel && /^HorseGPT (Fast|Deep)$/.test(m.modelLabel)) return m.modelLabel;
  if (!m.model && !m.modelLabel) return null;
  const base = / · deep\b/.test(m.model ?? "") || /deep/i.test(m.modelLabel ?? "") ? "HorseGPT Deep" : "HorseGPT Fast";
  return `${base}${backup}`;
}
