import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";

export type DrawRecord = { id: string; version: number; kind: string; seed: string | null; detail: string | null; made_at: string; made_by: string | null; who: string };

/** The classes of an event that already have saved runs. */
export async function classesWithRuns(eventId: string): Promise<{ ids: Set<string>; failed: boolean }> {
  const { sb } = await db();
  const { data, error } = await sb.from("results").select("class_id").eq("event_id", eventId).in("status", ["unofficial", "official", "corrected"]);
  const r = loaded(data as { class_id: string }[] | null, error, "results");
  return { ids: new Set(r.rows.map((x) => x.class_id)), failed: r.failed };
}

/** Every draw and change of one class, newest first, with who made it. */
export async function drawHistory(classId: string): Promise<Loaded<DrawRecord>> {
  const { sb } = await db();
  const { data, error } = await sb.from("class_draws").select("id,version,kind,seed,detail,made_at,made_by").eq("class_id", classId).order("version", { ascending: false });
  const r = loaded(data as Omit<DrawRecord, "who">[] | null, error, "class_draws");
  const people = [...new Set(r.rows.flatMap((x) => (x.made_by ? [x.made_by] : [])))];
  const names = new Map(await Promise.all(people.map(async (id) => {
    const card = await sb.rpc("member_card", { p_user: id });
    return [id, (card.data as { display_name: string }[] | null)?.[0]?.display_name ?? "A member"] as const;
  })));
  return { failed: r.failed, rows: r.rows.map((x) => ({ ...x, who: (x.made_by && names.get(x.made_by)) || "A member" })) };
}
