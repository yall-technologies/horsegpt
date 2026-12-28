import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The member's own database session when they work for this stallion, else null. The database decides. */
export async function stallionDesk(animalId: string | null) {
  if (!animalId) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("stallion_side", { p_animal: animalId });
  return data === true ? sb : null;
}
