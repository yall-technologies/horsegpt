// The member's own lists an action may have to look in, read with their own sign-in, only when one needs them.
import "server-only";
import { listCalendar } from "@/lib/data/calendar";
import { myListings } from "@/lib/data/market";
import { listGoals } from "@/lib/data/ride";
import { listStock } from "@/lib/data/stock";
import { searchEvents, getEventPage, type EventHit } from "@/lib/data/events";
import { addDays } from "@/lib/care-dates";
import type { Loaders } from "../../domain/guided/actions";
import { best, matchShow } from "../../domain/guided/actions/specs/show-match";
import type { OpenShow } from "../../domain/guided/actions/types";

// The same window the calendar actions look in.
const BACK_DAYS = 60, AHEAD_DAYS = 365, MOST_ITEMS = 500;
// Shows: the soonest upcoming ones, plus a search for each telling word of the message.
const MOST_SOONEST = 40, MOST_PER_WORD = 20, MOST_WORDS = 6, MOST_PAGES = 12, SHORTEST_WORD = 4;
const NOT_SEARCHED = new Set("enter entry sign show shows class event events with riding rider please draw early middle late open".split(" "));

const shaped = (e: EventHit): OpenShow => ({ slug: e.slug, name: e.name, on: e.starts_on, place: [e.venue, e.city, e.state].filter(Boolean).join(", "), classes: [] });

async function openShows(message: string, today: string): Promise<OpenShow[] | null> {
  const words = [...new Set(message.toLowerCase().split(/[^a-z0-9]+/))].filter((w) => w.length >= SHORTEST_WORD && !NOT_SEARCHED.has(w)).slice(0, MOST_WORDS);
  const found = await Promise.all([
    searchEvents({ from: today, limit: MOST_SOONEST }),
    ...words.map((q) => searchEvents({ q, from: today, limit: MOST_PER_WORD })),
  ]);
  if (found.some((f) => f.failed)) return null;
  const now = Date.now();
  const bySlug = new Map(found.flatMap((f) => f.rows)
    .filter((e) => e.status !== "cancelled" && e.status !== "final" && !(e.entries_close_at && Date.parse(e.entries_close_at) <= now))
    .map((e) => [e.slug, e]));
  // Best name matches first, so two shows that fit equally are both kept. The rest follow by date.
  let left = [...bySlug.values()].sort((a, b) => a.starts_on.localeCompare(b.starts_on)).map(shaped);
  const chosen: OpenShow[] = [];
  while (left.length && chosen.length < MOST_PAGES) {
    const named = best(left.map((s) => matchShow(message, s)).filter((m) => m.strong > 0)).map((m) => m.row);
    const next = named.length ? named : left;
    chosen.push(...next.slice(0, MOST_PAGES - chosen.length));
    left = left.filter((s) => !next.includes(s));
  }
  const pages = await Promise.all(chosen.map((s) => getEventPage(s.slug)));
  if (pages.some((p) => p.failed)) return null;
  return chosen.map((s, i) => ({ ...s, classes: (pages[i]?.page?.classes ?? []).filter((c) => c.status === "open").map((c) => ({ id: c.id, name: c.name })) }));
}

export function actLoaders(today: string, tz: string): Loaders {
  return {
    shows: (message) => openShows(message, today),
    calendar: async () => {
      const { rows, failed } = await listCalendar(addDays(today, -BACK_DAYS), addDays(today, AHEAD_DAYS), tz, {}, { includeOverdue: true, limit: MOST_ITEMS });
      return failed ? null : rows.map((r) => ({ id: r.id, title: r.title, kind: r.kind, on: r.on, horseIds: r.animalIds }));
    },
    goals: async () => {
      const { rows, failed } = await listGoals();
      return failed ? null : rows.filter((g) => !g.done_at).map((g) => g.title);
    },
    ads: async () => {
      const { rows, state } = await myListings();
      return state === "ok" ? rows.map((a) => a.title) : null;
    },
    tags: async () => {
      const { rows, state } = await listStock();
      return state === "error" ? null : rows.map((s) => s.tag);
    },
  };
}
