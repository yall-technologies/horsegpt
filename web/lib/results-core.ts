// Pure helpers for results and events (no server imports, so unit tests can load them).
import type { ResultRow } from "./extract/core.ts";

export type EventCard = {
  id: string; name: string; startsOn: string | null; endsOn: string | null; city: string | null; producer: string | null;
  entriesCloseAt: string | null; resultsStatus: "none" | "in" | "final"; entered: boolean; source: string | null;
};
export type EventStatus = { key: "live" | "closes" | "open" | "results" | "final" | "upcoming" | "past"; label: string; tone: "teal" | "warn" | "ok" | "neutral" };

const DAY = 86_400_000;
const dayStart = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

// Plain status tag for an event card: Live now, Closes in 3d, Results in, Final.
export function eventStatus(e: EventCard, now = new Date()): EventStatus {
  const today = dayStart(now.toISOString());
  const start = e.startsOn ? dayStart(e.startsOn) : null;
  const end = e.endsOn ? dayStart(e.endsOn) : start;
  if (e.resultsStatus === "final") return { key: "final", label: "Final", tone: "neutral" };
  if (start != null && end != null && today >= start && today <= end) return { key: "live", label: "Live now", tone: "teal" };
  if (e.resultsStatus === "in") return { key: "results", label: "Results in", tone: "ok" };
  if (e.entriesCloseAt) {
    const left = Date.parse(e.entriesCloseAt) - now.getTime();
    if (left > 0) {
      const days = Math.ceil(left / DAY);
      if (days <= 14) return { key: "closes", label: days <= 1 ? "Closes today" : `Closes in ${days}d`, tone: "warn" };
      return { key: "open", label: "Entries open", tone: "neutral" };
    }
  }
  if (start != null && start > today) return { key: "upcoming", label: "Coming up", tone: "neutral" };
  return { key: "past", label: "Waiting on results", tone: "neutral" };
}

export type HorseResults = { horse: string; recordId: string | null; rows: ResultRow[]; runs: number; placings: number; won: number; since: string | null; sources: string[] };

// Groups results by horse, newest first, with totals that only count what we hold ("since" the first row).
export function groupByHorse(rows: (ResultRow & { horse: string; recordId?: string | null })[]): HorseResults[] {
  const by = new Map<string, HorseResults>();
  for (const r of rows) {
    const g = by.get(r.horse) ?? { horse: r.horse, recordId: r.recordId ?? null, rows: [], runs: 0, placings: 0, won: 0, since: null, sources: [] };
    g.rows.push(r);
    g.runs += 1;
    if (r.place != null) g.placings += 1;
    g.won = Math.round((g.won + (r.money ?? 0)) * 100) / 100;
    if (r.date && (!g.since || r.date < g.since)) g.since = r.date;
    if (!g.sources.includes(r.source.label)) g.sources.push(r.source.label);
    by.set(r.horse, g);
  }
  for (const g of by.values()) g.rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return [...by.values()].sort((a, b) => (b.rows[0]?.date ?? "").localeCompare(a.rows[0]?.date ?? ""));
}

// "8.342" -> "8.342"; keeps the decimals as printed, never rounds a run time.
export function runTime(t: string | null | undefined): string | null {
  if (!t) return null;
  const m = /^\s*(\d{1,3}\.\d{2,3})\s*$/.exec(t);
  return m ? m[1] : t.trim();
}
