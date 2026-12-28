import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";

export type AwardScope = { eventId?: string; seriesId?: string };
export type Award = { id: string; kind: string; title: string; winner_name: string; winner_horse: string | null; note: string | null; event_sponsors: { name: string } | null };
export type Placed = { id: string; place: number; division: string | null; rider_name: string | null; horse_name: string | null; classes: { name: string } | null };
const PICK_LIMIT = 500;

export async function awards({ eventId, seriesId }: AwardScope): Promise<Loaded<Award>> {
  const { sb, userId } = await db();
  const id = eventId ?? seriesId;
  if (!userId || !id) return { rows: [], failed: false };
  const { data, error } = await sb.from("event_awards").select("id,kind,title,winner_name,winner_horse,note,event_sponsors(name)")
    .eq(eventId ? "event_id" : "series_id", id).order("sort").order("created_at");
  return loaded(data as unknown as Award[] | null, error, "event_awards");
}
/** What the office needs to record an award at an event: placed results and sponsors to pick from. */
export async function awardChoices(eventId: string) {
  const { sb } = await db();
  const [results, sponsors] = await Promise.all([
    sb.from("results").select("id,place,division,rider_name,horse_name,classes(name)").eq("event_id", eventId).not("place", "is", null)
      .in("status", ["unofficial", "official", "corrected"]).order("class_id").order("division").order("place").limit(PICK_LIMIT),
    sb.from("event_sponsors").select("id,name").eq("event_id", eventId).order("sort").order("name"),
  ]);
  return {
    placed: loaded(results.data as unknown as Placed[] | null, results.error, "results").rows,
    sponsors: loaded(sponsors.data as { id: string; name: string }[] | null, sponsors.error, "event_sponsors").rows,
  };
}
