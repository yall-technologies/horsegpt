import "server-only";
import { supabaseServer } from "@core/supabase/server";

export async function keepsOffspring(parentId: string): Promise<boolean> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("offspring_keeper", { p_parent: parentId });
  return data === true;
}
