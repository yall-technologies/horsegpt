import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { ownRef } from "@/lib/horse-ref";
import { loadRows, type Loaded } from "@core/data/safe";

/** A horse page address ("a-<uuid>", a bare uuid or a registry id) -> the HorseGPT horse. My own copy of a registry horse comes first. */
export async function animalForRef(ref: string): Promise<{ id: string | null; state: Loaded<unknown>["state"] }> {
  const own = ownRef(ref);
  if (own) return { id: own, state: "ok" };
  const [sb, me] = await Promise.all([supabaseServer(), getMe()]);
  const [mine, linked] = await Promise.all([
    loadRows<{ id: string }>(sb.from("animals").select("id").eq("registry_ref", ref).eq("owner_id", me?.userId ?? null).is("hidden_at", null).limit(1)),
    loadRows<{ animal_id: string }>(sb.from("horse_links").select("animal_id").eq("registry_horse_id", ref).limit(1)),
  ]);
  return { id: mine.rows[0]?.id ?? linked.rows[0]?.animal_id ?? null, state: mine.state === "ok" ? linked.state : mine.state };
}
