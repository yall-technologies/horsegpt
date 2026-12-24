import "server-only";
import { readAll } from "@/lib/read-all";
import { call, fixMoney, resultsFor, type EventHit, type Kind, type Loaded, type ResultLine, type Src } from "@/lib/data/results-read";

// What an event's own page says (producer, arena, entry details, ground rules), the events of one producer, venue or
// town, and every result of one horse or rider. Functions: web/supabase/yalls-backend/20261223_names_7_read_results.sql.

export type EventPage = {
  producer: string | null; stock_contractor: string | null; venue: string | null; address: string | null; end_date: string | null;
  details: [string, string][]; files: { name: string; url: string }[]; source_url: string | null; pulled_at: string | null;
};
export type EventAt = EventHit & { venue: string | null; producer: string | null; total: number };
export type At = "producer" | "venue" | "town";
export const isAt = (s: string | undefined): s is At => s === "producer" || s === "venue" || s === "town";

/** Null when the source has no page for the event, or the lookup isn't installed yet. */
export async function eventPage(src: Src, ref: string): Promise<EventPage | null> {
  if (src !== "barrel") return null;
  const r = await call<EventPage>("horsegpt_event_details", { p_src: src, p_ref: ref.slice(0, 120) });
  return r.ok ? r.data[0] ?? null : null;
}

export const eventsAt = (what: At, name: string, limit: number, offset: number) =>
  call<EventAt>("horsegpt_events_at", { p_what: what, p_name: name.slice(0, 160), p_limit: limit, p_offset: offset },
    (e) => ({ ...fixMoney(e), total: Number(e.total) }));

const CHUNK = 500;
const MOST = 50_000; // the furthest row horsegpt_results_for will read to
/** Every published result of one horse or rider, for true totals. */
export const allResultsFor = (kind: Kind, src: Src, ref: string): Promise<Loaded<ResultLine[]>> =>
  readAll((limit, offset) => resultsFor(kind, src, ref, limit, offset), CHUNK, MOST);
