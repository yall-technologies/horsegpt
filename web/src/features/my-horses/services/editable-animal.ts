import { supabaseServer } from "@core/supabase/server";
import { UUID } from "../domain/horse-actions-shared";

export async function editableAnimal(id: string) {
  if (!UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.rpc("can_edit_animal", { p_animal: id });
  return data === true ? sb : null;
}
