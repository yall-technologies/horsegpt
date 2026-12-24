import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { findAppHorses, type AppHorse } from "@features/uploads-documents/server";
import { searchEntities, type EntityHit } from "@/lib/data/entities";
import { findPeople } from "@/lib/data/profiles";
import { searchEvents, type EventHit } from "@/lib/data/events";
import { CLOSE_SPELLINGS, SHORTEST_GUESS, withSpelling, type Spelled } from "@/lib/spelling-core";
import { memberSpelling, recordSpelling } from "@/lib/data/spelling";

const PER_GROUP = 8;
type Found = { mine: AppHorse[]; records: { rows: EntityHit[] }; people: Awaited<ReturnType<typeof findPeople>> | null; events: { rows: EventHit[] } };
const NOTHING: Found = { mine: [], records: { rows: [] }, people: null, events: { rows: [] } };

async function search(q: string): Promise<Found> {
  const [mine, records, people, events] = await Promise.all([
    supabaseServer().then((sb) => findAppHorses(sb, q, PER_GROUP)).catch(() => NOTHING.mine),
    searchEntities(q, "all", PER_GROUP).catch(() => NOTHING.records),
    findPeople(q).catch(() => null),
    searchEvents({ q, limit: PER_GROUP }).catch(() => NOTHING.events),
  ]);
  return { mine, records, people, events };
}

const isEmpty = (f: Found) =>
  f.mine.length + f.records.rows.length + f.events.rows.length + (f.people?.members.rows.length ?? 0) + (f.people?.pages.rows.length ?? 0) === 0;

/**
 * The top bar search: horses, records, people, pages and events. When nothing matches, looks again with the closest spelling,
 * then for members whose name is close. respell is off when the words already lead somewhere, such as a screen.
 */
export async function searchAll(q: string, respell: boolean): Promise<Spelled<Found>> {
  if (q.length < 2) return { found: NOTHING, spelling: null };
  const { found, spelling } = await withSpelling(q, search, (f) => respell && isEmpty(f), async (words) => {
    const [own, records] = await Promise.all([memberSpelling(words, ["horse", "page", "event"]), recordSpelling(words)]);
    return [...new Set([...own.slice(0, 1), ...records.slice(0, 1), ...own.slice(1, 2), ...records.slice(1, 2)])];
  });
  if (!respell || q.length < SHORTEST_GUESS || !isEmpty(found)) return { found, spelling };
  const near = { ...found, people: await findPeople(q, true).catch(() => null) };
  return isEmpty(near) ? { found, spelling } : { found: near, spelling: CLOSE_SPELLINGS };
}
