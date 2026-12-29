// The member's own entries, from HorseGPT and from other sites, in one list: what's next, what's over and what it cost.
export type MyRun = {
  id: string; from: "here" | "outside"; event_id: string | null; event: string; slug: string | null; starts_on: string; ends_on: string | null; place: string | null; tz: string | null;
  class_name: string | null; horse: string | null; rider: string | null; status: string; fee_cents: number | null; draw: number | null; run_at: string | null; back_number: string | null;
};
export type Show = { key: string; event: string; slug: string | null; starts_on: string; ends_on: string | null; place: string | null; tz: string | null; runs: MyRun[] };
export type Season = { year: string; shows: number; entries: number; fee_cents: number; scratched: number };

const YEAR = 4;
const OUT = new Set(["scratched", "cancelled"]);
export const isOut = (r: Pick<MyRun, "status">) => OUT.has(r.status);

export function byShow(runs: MyRun[]): Show[] {
  const shows = new Map<string, Show>();
  for (const r of runs) {
    const key = r.event_id ?? `${r.event.toLowerCase()}|${r.starts_on}`;
    const s = shows.get(key) ?? { key, event: r.event, slug: r.slug, starts_on: r.starts_on, ends_on: r.ends_on, place: r.place, tz: r.tz, runs: [] };
    s.runs.push(r);
    shows.set(key, s);
  }
  return [...shows.values()].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}
export function splitShows(shows: Show[], today: string): { now: Show[]; ahead: Show[]; past: Show[] } {
  const last = (s: Show) => s.ends_on ?? s.starts_on;
  return { now: shows.filter((s) => s.starts_on <= today && last(s) >= today), ahead: shows.filter((s) => s.starts_on > today), past: shows.filter((s) => last(s) < today).reverse() };
}
/** Totals by calendar year. Scratched entries are counted apart and their fees left out. */
export function seasons(runs: MyRun[]): Season[] {
  const years = new Map<string, MyRun[]>();
  for (const r of runs) years.set(r.starts_on.slice(0, YEAR), [...(years.get(r.starts_on.slice(0, YEAR)) ?? []), r]);
  return [...years].map(([year, rows]) => {
    const kept = rows.filter((r) => !isOut(r));
    return { year, shows: byShow(kept).length, entries: kept.length, fee_cents: kept.reduce((n, r) => n + (r.fee_cents ?? 0), 0), scratched: rows.length - kept.length };
  }).sort((a, b) => b.year.localeCompare(a.year));
}
const cell = (v: string | number | null) => { const s = String(v ?? ""); return /[",\n]|^[=+@-]/.test(s) ? `"${(/^[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""')}"` : s; };
export function runsCsv(runs: MyRun[], dollars: number): string {
  const head = ["Show", "First day", "Place", "Class", "Horse", "Rider", "Status", "Entry fee", "Draw", "Run time", "Entered on"];
  return [head, ...runs.map((r) => [r.event, r.starts_on, r.place, r.class_name, r.horse, r.rider, r.status, r.fee_cents == null ? "" : (r.fee_cents / dollars).toFixed(2), r.draw, r.run_at, r.from === "here" ? "HorseGPT" : "Another site"])]
    .map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
