import "server-only";
import { db } from "@core/data/db";
import { loadAll, loadRows } from "@core/data/safe";

export type Meeting = { id: string; title: string; starts_at: string; ends_at: string | null; place: string | null; agenda: string | null; minutes: string | null; called_off: boolean };
export type Mark = { meeting_id: string; rider_id: string; going: string | null; came: boolean | null };
const COLUMNS = "id,title,starts_at,ends_at,place,agenda,minutes,called_off";

export async function meetings(group: string) {
  const { sb } = await db();
  return loadRows<Meeting>(sb.from("club_meetings").select(COLUMNS).eq("group_id", group).order("starts_at", { ascending: false }));
}
export async function meeting(group: string, id: string): Promise<Meeting | null> {
  const { sb } = await db();
  return (await loadRows<Meeting>(sb.from("club_meetings").select(COLUMNS).eq("group_id", group).eq("id", id))).rows[0] ?? null;
}
/** Going and came marks: the database hands a family only its own riders'. */
export async function marks(meetingIds: string[]) {
  const { sb } = await db();
  return loadAll<Mark>((from, to) => sb.from("club_marks").select("meeting_id,rider_id,going,came").in("meeting_id", meetingIds).order("meeting_id").order("rider_id").range(from, to));
}
