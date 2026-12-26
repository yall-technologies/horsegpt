import "server-only";
import { cache } from "react";
import { eventCounts } from "@/lib/data/event-counts";
import { eventsAt, type EventAt } from "@/lib/data/event-pages";
import { eventPlacings, type Placing } from "@/lib/data/results-read";

export type PastShow = { show: EventAt; lines: Placing[] };
const LOOK_AT = 50;

/** The latest shows at an arena or by a producer that have results, each with the lines of its main timed sport. Null when they didn't load. */
export const pastShows = cache(async (what: "venue" | "producer", name: string, most: number): Promise<PastShow[] | null> => {
  const all = await eventsAt(what, name, LOOK_AT, 0);
  if (!all.ok) return null;
  const held = all.data.filter((e) => (e.results ?? 0) > 0).slice(0, most);
  const got = await Promise.all(held.map(async (show) => ({ show, placings: await eventPlacings(show.src, show.ref), counts: await eventCounts(show.src, show.ref) })));
  return got.flatMap(({ show, placings, counts }) => (placings.ok ? [{ show, lines: placings.data.filter((l) => !counts.timed || counts.timed.includes(l.class_name ?? "")) }] : []));
});
