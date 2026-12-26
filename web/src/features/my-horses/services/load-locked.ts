import "server-only";
import { supabaseServer } from "@core/supabase/server";

type Facts = Record<string, unknown>;

/** The boxes that are locked on this horse and already say something. If it can't be checked none show as locked, and the database still refuses the change. */
export async function loadLocked(animalId: string): Promise<string[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("horse_locked", { p_animal: animalId });
  const locked = Array.isArray(data) ? (data as string[]) : [];
  if (!locked.length) return [];
  const { data: horse } = await sb.from("animals").select("name,foal_year,foaled_on,breed,color,sex,sire,dam,registry_ref").eq("id", animalId).maybeSingle();
  return locked.filter((c) => (horse as Facts | null)?.[c]);
}
