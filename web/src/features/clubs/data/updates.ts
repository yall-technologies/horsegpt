import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Update = { id: string; body: string; created_at: string };
const SHOWN = 10;

/** The latest news: the whole club's, or one camp's. */
export async function updates(group: string, campId: string | null) {
  const { sb } = await db();
  const q = sb.from("club_updates").select("id,body,created_at").eq("group_id", group);
  return loadRows<Update>((campId ? q.eq("camp_id", campId) : q.is("camp_id", null)).order("created_at", { ascending: false }).limit(SHOWN));
}
