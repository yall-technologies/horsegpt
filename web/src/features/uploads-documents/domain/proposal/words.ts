// Small wording and counting helpers for the upload review.
import { type Extraction, type Line, type MatchContext, type RegistryFoal, type ResultRow, type SourceTag, yearOf, SOURCE } from "../extract-core-shared.ts";
import { normName } from "../norm-name.ts";
import { ordinal } from "../ordinal.ts";

export const isIbrPlaceholder = (a: { name: string; year: string | null }) => /\d{2}IBR\b/.test(a.name) && a.year === "1901";


export function sourceFor(e: Extraction): SourceTag {
  if (e.read.document_kind === "registration_paper") return SOURCE.paper;
  if (e.read.document_kind === "earnings_report")
    return /equi-?stat/i.test(e.read.document_title) ? SOURCE.report : { kind: "report", label: "From earnings report" };
  return SOURCE.upload;
}


export const SEX_WORD: Record<string, { pron: string; obj: string }> = {
  stallion: { pron: "he", obj: "him" }, gelding: { pron: "he", obj: "him" }, colt: { pron: "he", obj: "him" },
  mare: { pron: "she", obj: "her" }, filly: { pron: "she", obj: "her" },
};

export function pronouns(sex: string | null) {
  return SEX_WORD[(sex ?? "").toLowerCase()] ?? { pron: "it", obj: "it" };
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const listNames = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function countLines(lines: Line[]): number {
  return lines.reduce((n, l) => {
    const m = /^(\d+)\s/.exec(l.strong);
    if (m && !/result|show|check/.test(l.strong)) return n + Number(m[1]);
    if (/result|show|check/.test(l.strong)) return n;
    return n + l.strong.split(/, | and /).length;
  }, 0);
}

export function yearSpan(rows: ResultRow[]) {
  const ys = rows.map((r) => yearOf(r.date)).filter(Boolean).sort();
  return ys.length ? (ys[0] === ys[ys.length - 1] ? ys[0]! : `${ys[0]} to ${ys[ys.length - 1]}`) : "";
}

export function uniqueFoals(list: RegistryFoal[]) {
  const seen = new Set<string>();
  return list.filter((f) => (seen.has(normName(f.name)) ? false : (seen.add(normName(f.name)), true)));
}

export function foalItem(f: RegistryFoal, ctx: MatchContext) {
  const best = ctx.results.filter((r) => r.horse_name && normName(r.horse_name) === normName(f.name) && r.money)
    .sort((a, b) => (b.money ?? 0) - (a.money ?? 0))[0];
  return {
    name: f.name,
    detail: [yearOf(f.foaled), best ? `${best.place ? ordinal(best.place) + ", " : ""}${best.event}${best.date ? ` ${yearOf(best.date)}` : ""}` : null].filter(Boolean).join(" · "),
    money: best?.money ?? null,
  };
}

export function conceptionShort(s: string, long: boolean) {
  const t = s.toLowerCase();
  const parts = [t.includes("embryo") ? "Embryo transfer" : null, long && t.includes("frozen") ? "frozen semen" : null, long && t.includes("cooled") ? "cooled semen" : null].filter(Boolean);
  return parts.length ? parts.join(", ") : cap(s);
}
