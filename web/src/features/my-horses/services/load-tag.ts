import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type HorseTag = { token: string; is_on: boolean; picks_hidden: boolean; note: string | null; contact_ids: string[]; vet_ids: string[] };

/** The horse's tag for the people who manage it. Everyone else gets nothing. */
export async function loadTag(animalId: string): Promise<{ tag: HorseTag | null; canManage: boolean; failed: boolean }> {
  const sb = await supabaseServer();
  const [r, may] = await Promise.all([
    loadRows<HorseTag>(sb.from("horse_tags").select("token,is_on,picks_hidden,note,contact_ids,vet_ids").eq("animal_id", animalId)),
    sb.rpc("can_manage_animal", { p_animal: animalId }),
  ]);
  return { tag: r.rows[0] ?? null, canManage: may.data === true, failed: r.state === "error" || Boolean(may.error) };
}
