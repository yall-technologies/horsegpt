import "server-only";
import { db } from "@core/data/db";
import { LIST } from "../config/limits";

/** The member's own horses, by barn name, for a pick list. */
export async function myHorseChoices(): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("animals").select("id,name,barn_name").eq("owner_id", userId).is("hidden_at", null).order("name").limit(LIST.myHorses);
  return ((data ?? []) as { id: string; name: string; barn_name: string | null }[]).map((h) => ({ id: h.id, name: h.barn_name?.trim() ? `${h.barn_name.trim()} (${h.name})` : h.name }));
}
