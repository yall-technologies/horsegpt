// Money screens beyond the basics: month compare, cost per horse per month, budgets, profit or loss, recurring bills. Pure.
import type { ReportExpense } from "./expense-csv.ts";

export const addMonths = (ym: string, n: number) => {
  const t = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

export type Slice = { all: number; byKind: Map<string, number>; byHorse: Map<string, number> };
export function slice(rows: ReportExpense[], inRange: (date: string) => boolean): Slice {
  const s: Slice = { all: 0, byKind: new Map(), byHorse: new Map() };
  const add = (m: Map<string, number>, k: string, c: number) => m.set(k, (m.get(k) ?? 0) + c);
  for (const e of rows) {
    if (!inRange(e.date)) continue;
    s.all += e.cents; add(s.byKind, e.kind, e.cents);
    if (e.splits.length) for (const p of e.splits) add(s.byHorse, p.animalId, p.cents); else add(s.byHorse, e.animalId ?? "", e.cents);
  }
  return s;
}
/** This month, last month, the same month a year ago, and the year so far (to the end of this month). */
export function compareMonths(rows: ReportExpense[], ym: string) {
  const only = (m: string) => (d: string) => d.slice(0, 7) === m;
  return {
    ym, last: addMonths(ym, -1), lastYear: addMonths(ym, -12),
    thisMonth: slice(rows, only(ym)), lastMonth: slice(rows, only(addMonths(ym, -1))), sameLastYear: slice(rows, only(addMonths(ym, -12))),
    ytd: slice(rows, (d) => d.slice(0, 4) === ym.slice(0, 4) && d.slice(0, 7) <= ym),
  };
}
/** Percent change words: "up 12%", "down 5%", "same", or "nothing to compare" when the earlier month was zero. */
export function changeWords(now: number, before: number): string {
  if (before === 0) return now === 0 ? "nothing either month" : "nothing to compare";
  const p = Math.round(((now - before) / before) * 100);
  return p === 0 ? "same" : p > 0 ? `up ${p}%` : `down ${-p}%`;
}

/** Cost per horse per month over the given months. Rows are horses (key ""= not tied to a horse). */
export function horseByMonth(rows: ReportExpense[], months: string[]) {
  const out = new Map<string, Map<string, number>>();
  for (const e of rows) {
    const m = e.date.slice(0, 7);
    if (!months.includes(m)) continue;
    const parts = e.splits.length ? e.splits.map((s) => [s.animalId, s.cents] as const) : [[e.animalId ?? "", e.cents] as const];
    for (const [h, c] of parts) { const r = out.get(h) ?? new Map(); r.set(m, (r.get(m) ?? 0) + c); out.set(h, r); }
  }
  return out;
}

// ---------------------------------------------------------------- budgets (monthly, per category, in cents)
export type Budgets = Record<string, number>;
export type BudgetRow = { kind: string; budget: number; spent: number; diff: number; state: "over" | "near" | "under" };
/** diff = budget - spent (negative = over). "near" is within the last 10% of the budget. */
export function budgetRows(spent: Map<string, number>, budgets: Budgets): BudgetRow[] {
  return Object.entries(budgets).filter(([, b]) => b > 0).map(([kind, budget]) => {
    const s = spent.get(kind) ?? 0;
    return { kind, budget, spent: s, diff: budget - s, state: s > budget ? "over" as const : s >= budget * 0.9 ? "near" as const : "under" as const };
  }).sort((a, b) => a.diff - b.diff);
}
export function parseBudgets(json: string | null): Budgets {
  try {
    const o = JSON.parse(json ?? "{}") as Record<string, unknown>;
    const out: Budgets = {};
    for (const [k, v] of Object.entries(o)) if (typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e10) out[k] = Math.round(v);
    return out;
  } catch { return {}; }
}

// ---------------------------------------------------------------- profit or loss per horse
export type Income = { winnings: number | null; board: number; other: number };
export type HorseProfit = { expenses: number; board: number; winnings: number | null; net: number; hasWinnings: boolean };
/** winnings null = nothing on file: it is left out of the net and shown as "no winnings on file", never as zero. */
export function horseProfit(expenses: number, i: Income): HorseProfit {
  const w = i.winnings;
  return { expenses, board: i.board + i.other, winnings: w, hasWinnings: w != null, net: (w ?? 0) + i.board + i.other - expenses };
}
/** Return on money spent, in percent, or null when nothing was spent. */
export const roiPercent = (net: number, expenses: number) => (expenses > 0 ? Math.round((net / expenses) * 100) : null);

// ---------------------------------------------------------------- recurring bills
export type Recurring = { id: string; label: string; kind: string; cents: number; vendor: string | null; day: number; horses: string[] };
export type MonthExpense = { date: string; kind: string; cents: number; vendor: string | null; notes: string; horses: { id: string; cents: number }[] };
const lastDay = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
export const recurringKey = (ym: string, r: Recurring) => `recurring:${r.id}:${ym}`;
/** The month's rows from templates. A template already made this month (its key is in the notes of existing expenses) is skipped. */
export function monthRows(templates: Recurring[], ym: string, existingNotes: string[], equalSplit: (c: number, ids: string[]) => { id: string; cents: number }[]): MonthExpense[] {
  return templates.filter((t) => t.cents > 0 && !existingNotes.some((n) => n.includes(recurringKey(ym, t)))).map((t) => ({
    date: `${ym}-${String(Math.min(Math.max(t.day, 1), lastDay(ym))).padStart(2, "0")}`, kind: t.kind, cents: t.cents, vendor: t.vendor,
    notes: `${t.label} (${recurringKey(ym, t)})`, horses: equalSplit(t.cents, t.horses),
  }));
}
export function parseRecurring(json: string | null): Recurring[] {
  try {
    const a = JSON.parse(json ?? "[]");
    return (Array.isArray(a) ? a : []).filter((r) => r && typeof r.id === "string" && typeof r.kind === "string" && Number.isInteger(r.cents) && r.cents > 0 && Number.isInteger(r.day))
      .map((r) => ({ id: String(r.id).slice(0, 40), label: String(r.label ?? "").slice(0, 80), kind: r.kind, cents: r.cents, vendor: r.vendor ? String(r.vendor).slice(0, 120) : null,
        day: r.day, horses: Array.isArray(r.horses) ? r.horses.filter((h: unknown) => typeof h === "string").slice(0, 50) : [] }));
  } catch { return []; }
}
