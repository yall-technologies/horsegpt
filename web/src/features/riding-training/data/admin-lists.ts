import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { RideList } from "../domain/ride-lists";

export type AdminEntry = { key: string; label: string; detail: Record<string, unknown>; position: number; active: boolean };
const MOST = 500;

/** The built-in entries of one list, switched off ones included (only an admin can read those). */
export async function adminEntries(list: RideList): Promise<Loaded<AdminEntry>> {
  const { sb } = await db();
  const { data, error } = await sb.from("ride_lists").select("key,label,detail,position,active").eq("list", list).is("user_id", null)
    .order("position").order("label").limit(MOST);
  return loaded((data ?? []) as AdminEntry[], error, `admin ride list ${list}`);
}
