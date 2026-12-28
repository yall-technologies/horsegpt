import "server-only";
import { supabaseServer } from "@core/supabase/server";

type Sides = { mare_animal_id: string | null; stallion_animal_id: string | null };

/** May I log things on this breeding? Someone who only asked, or a linked parent, reads it but doesn't keep it. */
export async function canChange(b: Sides): Promise<boolean> {
  const sb = await supabaseServer();
  const [mare, stallion] = await Promise.all([
    b.mare_animal_id ? sb.rpc("can_edit_animal", { p_animal: b.mare_animal_id }) : null,
    b.stallion_animal_id ? sb.rpc("stallion_side", { p_animal: b.stallion_animal_id }) : null,
  ]);
  return mare?.data === true || stallion?.data === true;
}
