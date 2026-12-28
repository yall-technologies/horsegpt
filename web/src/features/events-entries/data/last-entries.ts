import "server-only";
import { db } from "@core/data/db";
import type { PastLine } from "../domain/entry-lines";

const LOOK_BACK = 40;
type Row = { event_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; start_pref: string; classes: { name: string } | null; events: { name: string } | null };

/** What the member entered at the last other show, for "Same as last time". */
export async function lastEntries(notEvent: string): Promise<{ event: string; lines: PastLine[] } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("entries").select("event_id,animal_id,horse_name,rider_name,start_pref,classes(name),events(name)").eq("entrant_id", userId).neq("event_id", notEvent)
    .neq("status", "cancelled").order("created_at", { ascending: false }).limit(LOOK_BACK);
  const rows = (data ?? []) as unknown as Row[];
  const newest = rows[0];
  if (!newest?.events) return null;
  return { event: newest.events.name, lines: rows.filter((r) => r.event_id === newest.event_id && r.classes).map((r) => ({ className: r.classes?.name ?? "", horse: r.animal_id, horseName: r.horse_name, rider: r.rider_name, pref: r.start_pref })) };
}
