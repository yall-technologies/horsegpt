import { MARKER } from "./answer-format.ts";

// Tidy an answer's sources: one entry per page, numbered 1..n in the order the answer cites them,
// with the [n] markers in the text rewritten to match. Sources the answer never cites are dropped.
export type Cite = { id: number; label: string; href: string };

function hostOf(href: string) {
  try { return new URL(href).hostname.replace(/^www\./, "").toLowerCase(); } catch { return ""; }
}

function pageKey(href: string) {
  try {
    const u = new URL(href);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) u.searchParams.delete(k);
    return u.hostname.replace(/^www\./, "").toLowerCase() + u.pathname.replace(/\/+$/, "").toLowerCase() + u.search;
  } catch { return href.replace(/\/+$/, "").toLowerCase(); }
}

export function tidyCitations(text: string, cites: Cite[]): { text: string; citations: Cite[] } {
  // Same page (or same title on the same site) counts once: map every id to the first one seen.
  const byKey = new Map<string, number>();
  const canon = new Map<number, number>();
  for (const c of cites) {
    const keys = [pageKey(c.href), `${hostOf(c.href)}|${c.label.trim().toLowerCase()}`];
    const hit = keys.map((k) => byKey.get(k)).find((v) => v !== undefined);
    const id = hit ?? c.id;
    keys.forEach((k) => { if (!byKey.has(k)) byKey.set(k, id); });
    canon.set(c.id, id);
  }
  const byId = new Map(cites.map((c) => [c.id, c]));
  const renum = new Map<number, number>(); // canonical id -> new number, by first mention
  const kept: Cite[] = [];
  const out = text.replace(MARKER, (_m, list: string) => {
    const nums: number[] = [];
    for (const raw of list.split(",")) {
      const c = canon.get(Number(raw.trim()));
      const src = c === undefined ? undefined : byId.get(c);
      if (!src) continue;
      if (!renum.has(src.id)) { renum.set(src.id, renum.size + 1); kept.push({ ...src, id: renum.size }); }
      const n = renum.get(src.id)!;
      if (!nums.includes(n)) nums.push(n);
    }
    return nums.length ? `[${nums.sort((a, b) => a - b).join(", ")}]` : "";
  });
  // The same source twice in a row reads as one.
  return { text: out.replace(/(\[[\d, ]+\])(?:\s*\1)+/g, "$1").replace(/(\S) {2,}(?=\S)/g, "$1 ").replace(/ +([.,;:!?])/g, "$1"), citations: kept };
}
