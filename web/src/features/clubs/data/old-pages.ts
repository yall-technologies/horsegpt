import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

/** Names of club pages I made before clubs had an office. They hold nothing but a name. */
export async function myOldPages(): Promise<string[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { rows } = await loadRows<{ title: string }>(sb.from("club_barns").select("title").eq("owner_id", userId).order("created_at"));
  return rows.map((r) => r.title);
}
