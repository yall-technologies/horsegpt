// Horse wiki facts from HorseGPT's OWN results database (standings, event placings, sire offspring, sales, payouts).
// When the chat answers from our data, the facts it used are saved to the horse wiki too, so the wiki grows from
// every answer, not only web answers. Pure helpers (no database, no model) so they are unit tested
// (tests/unit/wiki-db-core.test.mjs). Saving: lib/wiki-db-facts.ts -> horsegpt.svc_fact_record_db.
import type { Placing, Progeny, Sale, Payout, Standing } from "@/lib/data/results-read";
import { NO_DIVISION, divisionLabel, divisionOrder } from "../../../../lib/division-words.ts";
import { trustFor } from "./fact-terms.ts";

const BARE_3 = 3;
const BARE_4 = 4;
const BARE_10 = 10;
const BARE_15 = 15;
const BARE_25 = 25;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_140 = 140;
const BARE_160 = 160;
const BARE_1000 = 1000;
export type DbFact = {
  kind: "horse" | "person" | "event"; subject: string; field: string; value: string;
  as_of: string | null; url: string | null; quote: string | null; trust: number;
  cls: "final_result" | "pedigree"; path: string;
};

const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// snake_case field names, at most 60 characters (the database checks ^[a-z0-9_]{1,60}$).
export function fieldKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, BARE_60).replace(/_+$/g, "") || "fact";
}

export function money(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? "" : `$${Math.round(n).toLocaleString("en-US")}`;
}

// Our data is a published source (3); 4 when its page is the association or official body itself.
export function dbTrust(url: string | null | undefined): number {
  return url && /^https?:\/\//i.test(url) && trustFor(url) === BARE_3 ? BARE_4 : BARE_3;
}

const isDate = (s: string | null | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, BARE_10) : null);

// Two rows for the same thing (a tie, two divisions with the same class name, a horse sold twice in a year) become
// one fact with both values, so they never look like two sources disagreeing.
export function mergeFacts(facts: DbFact[], max = 40): DbFact[] {
  const byKey = new Map<string, DbFact>();
  for (const f of facts) {
    const subject = clean(f.subject, BARE_160);
    const value = clean(f.value, BARE_1000);
    if (!subject || !value) continue;
    const key = `${f.kind}|${subject.toLowerCase()}|${f.field}`;
    const had = byKey.get(key);
    if (!had) { byKey.set(key, { ...f, subject, value }); continue; }
    const parts = had.value.split("; ");
    if (!parts.some((p) => p.toLowerCase() === value.toLowerCase())) had.value = clean([...parts, value].join("; "), BARE_1000);
  }
  return [...byKey.values()].slice(0, max);
}

// Season standings. Only finished seasons (this year's still change). Event page + each name's own line.
export function fromStandings(board: string, title: string, season: number, rows: Standing[], now = new Date()): DbFact[] {
  if (!Number.isInteger(season) || season >= now.getUTCFullYear()) return [];
  const path = `/standings?board=${encodeURIComponent(board)}&season=${season}`;
  const subject = `${season} ${clean(title, BARE_120)} standings`;
  const out: DbFact[] = [];
  for (const r of rows.slice(0, BARE_15)) {
    const m = money(r.money);
    out.push({ kind: "event", subject, field: `rank_${String(r.rank).padStart(2, "0")}`, value: `${r.name}${m ? ` (${m})` : ""}`,
      as_of: `${season}-12-31`, url: null, quote: null, trust: 3, cls: "final_result", path });
    out.push({ kind: r.kind === "horse" ? "horse" : "person", subject: r.name, field: fieldKey(`${season} ${title} standing`),
      value: `#${r.rank}${m ? `, ${m}` : ""}`, as_of: `${season}-12-31`, url: null, quote: null, trust: 3, cls: "final_result", path });
  }
  return mergeFacts(out);
}

// "open" + "1D" + "" + 1 -> "open_1d_place_1". A division already in the class name isn't said twice, and a long class name is cut before the place, never after.
function placeKey(p: Placing, n: number): string {
  const cls = fieldKey(p.class_name ?? "open");
  const div = p.division?.trim() && divisionLabel(p.division) !== NO_DIVISION ? fieldKey(p.division) : "";
  const tail = [div && !`_${cls}_`.includes(`_${div}_`) ? div : "", p.go_round ? fieldKey(p.go_round) : "", `place_${n}`].filter(Boolean).join("_");
  return `${cls.slice(0, Math.max(0, BARE_60 - tail.length - 1)).replace(/_+$/, "")}_${tail}`;
}

// Placings of one event: top 3 in each class, division and go-round.
export function fromPlacings(eventName: string | undefined, src: string, ref: string, rows: Placing[], date?: string | null): DbFact[] {
  const name = clean(eventName, BARE_140);
  if (!name) return [];
  const path = `/results/event/${src}/${encodeURIComponent(ref)}`;
  const out: DbFact[] = [];
  const times = new Map<string, Set<number>>();
  for (const p of rows) {
    if (divisionOrder(p.division) === 2) continue; // No time, Scratched, Disqualified: not a placing.
    const n = p.place_n ?? Number(p.place);
    if (!Number.isInteger(n) || n < 1 || n > BARE_3) continue;
    const who = [p.horse, p.rider].filter(Boolean).join(" / ");
    if (!who) continue;
    const field = placeKey(p, n);
    if (p.time_sec != null) times.set(field, (times.get(field) ?? new Set()).add(p.time_sec));
    const bits = [p.time_sec != null ? `${p.time_sec} sec` : "", p.score != null ? `score ${p.score}` : "", money(p.money)].filter(Boolean);
    out.push({ kind: "event", subject: name, field,
      value: `${who}${bits.length ? ` (${bits.join(", ")})` : ""}`, as_of: isDate(date), url: p.source_url ?? null,
      quote: null, trust: dbTrust(p.source_url), cls: "final_result", path });
  }
  // One place with different times is no tie: the sheet left out what sets those runs apart, so nobody is saved as the winner.
  return mergeFacts(out.filter((f) => (times.get(f.field)?.size ?? 0) <= 1));
}

// A sire's offspring found in results: each foal's sire (and dam), plus the sire's top earner.
export function fromProgeny(sire: string, rows: Progeny[]): DbFact[] {
  const s = clean(sire, BARE_120);
  if (!s || !rows.length) return [];
  const path = `/results/find?q=${encodeURIComponent(s)}`;
  const out: DbFact[] = [];
  for (const r of rows.slice(0, BARE_25)) {
    const p = `/results/horse/${r.src}/${encodeURIComponent(r.ref)}`;
    out.push({ kind: "horse", subject: r.horse, field: "sire", value: s, as_of: null, url: null, quote: null, trust: 3, cls: "pedigree", path: p });
    if (r.dam) out.push({ kind: "horse", subject: r.horse, field: "dam", value: r.dam, as_of: null, url: null, quote: null, trust: 3, cls: "pedigree", path: p });
  }
  const top = [...rows].filter((r) => r.money != null).sort((a, b) => (b.money ?? 0) - (a.money ?? 0))[0];
  if (top) out.push({ kind: "horse", subject: s, field: "top_earning_offspring_in_results", value: `${top.horse} (${money(top.money)})`,
    as_of: isDate(top.last_date), url: null, quote: null, trust: 3, cls: "final_result", path });
  return mergeFacts(out);
}

// Sale prices (sold only) and incentive or futurity payouts, by horse.
export function fromSales(sales: Sale[], payouts: Payout[]): DbFact[] {
  const out: DbFact[] = [];
  for (const x of sales.slice(0, BARE_15)) {
    if (!x.horse || !x.price || /no ?sale|rnr|not sold|out|withdrawn|scratch/i.test(x.status ?? "")) continue;
    const day = isDate(x.sale_date);
    out.push({ kind: "horse", subject: x.horse, field: fieldKey(`sale price ${day ? day.slice(0, BARE_4) : ""}`),
      value: `${x.price}${x.currency && x.currency !== "USD" ? ` ${x.currency}` : ""}`, as_of: day, url: x.source_url,
      quote: clean([x.sale_name, x.hip ? `hip ${x.hip}` : ""].filter(Boolean).join(", "), 500) || null,
      trust: dbTrust(x.source_url), cls: "final_result", path: `/sales?q=${encodeURIComponent(x.horse)}` });
  }
  for (const x of payouts.slice(0, BARE_15)) {
    if (!x.horse || !x.payout) continue;
    out.push({ kind: "horse", subject: x.horse, field: fieldKey(`payout ${x.program ?? ""} ${x.year ?? ""} ${x.class_name ?? ""}`),
      value: x.payout, as_of: null, url: x.source_url,
      quote: clean([x.place ? `place ${x.place}` : "", x.event].filter(Boolean).join(", "), 500) || null,
      trust: dbTrust(x.source_url), cls: "final_result", path: `/results/find?q=${encodeURIComponent(x.horse)}` });
  }
  return mergeFacts(out);
}
