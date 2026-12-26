// The numbers on the overview, reports and tax pages, from rows the database already added up by month, category and horse. Pure.
import { MONTHS_IN_YEAR, YMD } from "../config/money-limits";
import { lineOrder, type TaxLine } from "./categories";

export type TotalRow = { month: string; direction: "in" | "out"; categoryId: string | null; categoryKey: string | null; category: string; taxLine: string | null; animalId: string | null; cents: number; businessCents: number; count: number };
export type Sum = { key: string; label: string; in: number; out: number };

export const monthOf = (ymd: string) => ymd.slice(0, YMD.month);
export function sumOf(rows: TotalRow[], direction: "in" | "out"): number {
  return rows.reduce((n, r) => n + (r.direction === direction ? r.cents : 0), 0);
}
export function sumBy(rows: TotalRow[], key: (r: TotalRow) => string, label: (r: TotalRow) => string): Sum[] {
  const m = new Map<string, Sum>();
  for (const r of rows) {
    const s = m.get(key(r)) ?? { key: key(r), label: label(r), in: 0, out: 0 };
    s[r.direction] += r.cents;
    m.set(key(r), s);
  }
  return [...m.values()];
}
export const byMonth = (rows: TotalRow[]) => sumBy(rows, (r) => monthOf(r.month), (r) => monthOf(r.month)).sort((a, b) => a.key.localeCompare(b.key));
export const byCategory = (rows: TotalRow[]) => sumBy(rows, (r) => r.categoryId ?? "", (r) => r.category).sort((a, b) => b.out + b.in - (a.out + a.in));
export const byHorse = (rows: TotalRow[]) => sumBy(rows, (r) => r.animalId ?? "", (r) => r.animalId ?? "").sort((a, b) => b.out + b.in - (a.out + a.in));

/** The last n months ending with ym, oldest first. */
export function lastMonths(ym: string, n: number): string[] {
  const last = Number(ym.slice(0, YMD.year)) * MONTHS_IN_YEAR + Number(ym.slice(YMD.year + 1)) - 1;
  return Array.from({ length: n }, (_, i) => last - (n - 1 - i)).map((t) => `${Math.floor(t / MONTHS_IN_YEAR)}-${String((t % MONTHS_IN_YEAR) + 1).padStart(2, "0")}`);
}

export type TaxTotal = TaxLine & { cents: number; parts: { label: string; cents: number }[] };
/** Business cents by Schedule F line. A category without a line lands on the last line Admin lists ("Other"). */
export function taxTotals(rows: TotalRow[], direction: "in" | "out", lines: TaxLine[]): TaxTotal[] {
  const other = lines.at(-1) ?? { line: "", name: "Other" };
  const m = new Map<string, TaxTotal>();
  for (const r of rows) {
    if (r.direction !== direction || r.businessCents === 0) continue;
    const def = lines.find((l) => l.line === r.taxLine) ?? other;
    const t = m.get(def.line) ?? { ...def, cents: 0, parts: [] };
    t.cents += r.businessCents;
    const p = t.parts.find((x) => x.label === r.category);
    if (p) p.cents += r.businessCents; else t.parts.push({ label: r.category, cents: r.businessCents });
    m.set(def.line, t);
  }
  return [...m.values()].sort((a, b) => lineOrder(a.line) - lineOrder(b.line));
}
