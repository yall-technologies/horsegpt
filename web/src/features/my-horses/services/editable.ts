import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { ownRef } from "@/lib/horse-ref";

/** The member's own database session when they may change this horse, else null. The database decides. */
export async function editable(animalId: string) {
  if (!ownRef(animalId)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("can_edit_animal", { p_animal: animalId });
  return data === true ? sb : null;
}
