import "server-only";
import { isYmd } from "@/lib/care-dates";
import { AT_A_GLANCE, SECTIONS, PRESETS, allergyRows, buildTables, isSection, monthsAgo, type PresetKey, type ReportInput, type SectionKey } from "@/lib/care-report-plus";
import { KIND_LABEL, type ExpenseKind } from "@/lib/expense-csv";
import { careReport, listPlans, listReadings } from "./health";
import { listFeedPlans } from "./barn";
import { listExpenses } from "./money";
import type { Horse } from "./care";

// Everything a horse's care report needs, in the shape lib/care-report-plus.ts builds tables from.
export type Query = { from: string | null; to: string | null; sections: SectionKey[]; preset: PresetKey };
type Sp = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseQuery(sp: Sp, today: string): Query {
  const preset = (PRESETS.find((p) => p.key === one(sp.preset))?.key ?? "all") as Query["preset"];
  const p = PRESETS.find((x) => x.key === preset)!;
  const raw = ([] as string[]).concat(sp.s ?? []).filter(isSection);
  const sections = raw.length ? SECTIONS.map((s) => s.key).filter((k) => raw.includes(k)) : p.sections;
  const f = one(sp.from), t = one(sp.to);
  const from = isYmd(f) ? f : p.months ? monthsAgo(today, p.months) : null;
  return { from, to: isYmd(t) ? t : null, sections, preset };
}

/** toShare leaves out every record its writer kept to themselves, with its cost: that report goes to somebody outside. */
export async function loadReport(horse: Horse, q: Query, { toShare = false } = {}) {
  const want = (k: SectionKey) => q.sections.includes(k);
  const inRange = (d: string) => (!q.from || d >= q.from) && (!q.to || d <= q.to);
  const [rep, readings, plans, feed, exp, ever] = await Promise.all([
    careReport(horse.id, q.from, q.to, { toShare }),
    want("vitals") || q.preset !== "all" ? listReadings(horse.id, { toShare }) : Promise.resolve({ rows: [], state: "ok" as const }),
    want("meds") ? listPlans(horse.id) : Promise.resolve({ rows: [], state: "ok" as const }),
    want("feed") ? listFeedPlans() : Promise.resolve({ rows: [], state: "ok" as const }),
    want("expenses") ? listExpenses(q.from ?? "2000-01-01", q.to ?? "2999-12-31") : Promise.resolve({ rows: [], state: "ok" as const }),
    // An allergy counts however old it is, whatever dates were picked.
    AT_A_GLANCE.includes(q.preset) ? careReport(horse.id, null, null, { toShare }) : Promise.resolve({ rows: [], state: "ok" as const }),
  ]);
  const input: ReportInput = {
    rows: rep.rows,
    readings: readings.rows.filter((r) => inRange(r.date)),
    meds: plans.rows.map((m) => ({ drug: m.drug, dose: [m.dose, m.doseUnit].filter((x) => x != null && x !== "").join(" "), route: m.route, everyHours: m.everyHours, starts: m.startsAt.slice(0, 10), ends: m.endsOn, notes: m.notes }))
      .filter((m) => inRange(m.starts) || (m.ends ?? "9999") >= (q.from ?? "")),
    feed: feed.rows.filter((f) => f.animalId === horse.id).map((f) => ({ time: f.time, items: f.items.map((i) => [i.product, i.amount != null ? `${i.amount}${i.unit ? ` ${i.unit}` : ""}` : "", i.soaked ? "soaked" : ""].filter(Boolean).join(" ")).join("; "), notes: f.notes })),
    expenses: exp.rows.filter((e) => !toShare || !e.onlyMe).flatMap((e) => {
      const part = e.splits.length ? e.splits.find((s) => s.animalId === horse.id)?.cents : e.animalId === horse.id ? e.cents : undefined;
      return part == null ? [] : [{ date: e.date, kind: KIND_LABEL[e.kind as ExpenseKind] ?? e.kind, vendor: e.vendor, cents: part, notes: e.notes }];
    }),
  };
  const failed = [rep, readings, plans, feed, exp, ever].some((r) => r.state === "error");
  const missing = rep.state === "missing";
  return { input, tables: buildTables(input, q.sections), allergies: allergyRows(ever.rows), failed, missing };
}

export const queryString = (q: Query, extra: Record<string, string> = {}) => {
  const u = new URLSearchParams();
  if (q.preset !== "all") u.set("preset", q.preset);
  if (q.from) u.set("from", q.from);
  if (q.to) u.set("to", q.to);
  for (const s of q.sections) u.append("s", s);
  for (const [k, v] of Object.entries(extra)) u.set(k, v);
  return u.toString();
};
