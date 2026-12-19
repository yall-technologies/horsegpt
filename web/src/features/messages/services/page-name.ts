import "server-only";
import { supabaseServer } from "@core/supabase/server";

// A page's name and owner, for the page messages screens (profiles are public by default).
export async function pageName(page: string): Promise<{ name: string; owner_id: string } | null> {
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("name, owner_id").eq("id", page).maybeSingle();
  return data ? { name: String(data.name), owner_id: String(data.owner_id) } : null;
}
