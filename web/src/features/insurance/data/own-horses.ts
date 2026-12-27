import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { HorseChoice } from "@features/money";

/** Horses the member owns. Only an owner asks about insuring one. */
export async function ownHorses(): Promise<HorseChoice[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ id: string; name: string; barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId).order("name"));
  return r.rows.map((h) => ({ id: h.id, name: h.barn_name?.trim() || h.name }));
}
