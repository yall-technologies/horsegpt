import "server-only";
import { db } from "@core/data/db";
import { LIST } from "../config/limits";

/** The member's barns (farm pages they own), for "which barn is this camera in". */
export async function myBarns(): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("profiles").select("id,name").eq("owner_id", userId).eq("kind", "farm").order("name").limit(LIST.barns);
  return (data ?? []) as { id: string; name: string }[];
}
