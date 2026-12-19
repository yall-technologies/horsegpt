import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Named } from "./groups-i-run";

// Pages I own: what I may make a community's announcements.
export async function pagesIOwn(): Promise<Named[]> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  const { data } = u.user ? await sb.from("profiles").select("id, name").eq("owner_id", u.user.id) : { data: [] };
  return (data ?? []).map((p) => ({ id: String(p.id), name: String(p.name) }));
}
