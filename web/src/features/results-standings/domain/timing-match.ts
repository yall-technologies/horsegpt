// Ties timer-file rows to entries in a class (back number first, then rider and horse names). Phone-safe.
import { need } from "../../../core/data/need.ts";
import type { TimingRow } from "./timing-parse.ts";

export type EntryForMatch = { id: string; back: string | null; rider: string | null; horse: string | null; animalId: string | null; riderProfileId: string | null };
export type RowMatch = { entryId: string | null; animalId: string | null; riderProfileId: string | null; how: "back" | "names" | "none"; note: string | null };

export const nameKey = (s: string | null) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

/** Ties a timing row to an entry in the class: back number first, then rider + horse names. */
export function matchRow(row: Pick<TimingRow, "back" | "rider" | "horse">, entries: EntryForMatch[]): RowMatch {
  const none: RowMatch = { entryId: null, animalId: null, riderProfileId: null, how: "none", note: null };
  const pick = (e: EntryForMatch, how: RowMatch["how"], note: string | null = null): RowMatch =>
    ({ entryId: e.id, animalId: e.animalId, riderProfileId: e.riderProfileId, how, note });
  if (row.back) {
    const hits = entries.filter((e) => e.back && e.back.trim().toUpperCase() === row.back!.trim().toUpperCase());
    if (hits.length === 1) {
      const e = need(hits[0], "hits[0]");
      const differs = (row.horse && e.horse && nameKey(row.horse) !== nameKey(e.horse)) || (row.rider && e.rider && nameKey(row.rider) !== nameKey(e.rider));
      return pick(e, "back", differs ? `Back ${row.back} is entered as ${[e.rider, e.horse].filter(Boolean).join(" on ")}.` : null);
    }
    if (hits.length > 1) return { ...none, note: `Back ${row.back} is on ${hits.length} entries.` };
  }
  const r = nameKey(row.rider), h = nameKey(row.horse);
  if (r || h) {
    const hits = entries.filter((e) => (!r || nameKey(e.rider) === r) && (!h || nameKey(e.horse) === h) && (r ? nameKey(e.rider) : true) && (h ? nameKey(e.horse) : true));
    if (hits.length === 1) return pick(need(hits[0], "hits[0]"), "names");
  }
  return none;
}

