import "server-only";
import { supabaseServer } from "@core/supabase/server";

// Is this one of the horses the member can open (horsegpt.animals)? Saved uploads open on the horse page.
export async function isHorse(id: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const sb = await supabaseServer();
  const { data } = await sb.from("animals").select("id").eq("id", id).maybeSingle();
  return Boolean(data);
}
