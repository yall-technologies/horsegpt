import "server-only";
import { call, type Src } from "@/lib/data/results-read";
import { eventFigures, timedClasses, type SportCount } from "@/lib/run-words";

// How many runs an event holds for each sport, practice apart. Function: web/supabase/yalls-backend/20261225_records_22_event_counts.sql; the class names of each sport come with 20261225_records_28_show_sport.sql.

/** No figures when we have no count for the event, or the lookup isn't installed yet: the page then counts its own lines. */
export async function eventCounts(src: Src, ref: string): Promise<{ figures: [string, number][]; timed: string[] | null }> {
  const r = src === "barrel" ? await call<SportCount>("horsegpt_event_counts", { p_src: src, p_ref: ref.slice(0, 120) }) : null;
  const all = r?.ok ? r.data.map((c) => ({ ...c, runs: Number(c.runs), class_results: Number(c.class_results) })) : [];
  return { figures: eventFigures(all), timed: timedClasses(all) };
}
