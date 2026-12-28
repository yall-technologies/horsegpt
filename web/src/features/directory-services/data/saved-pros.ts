import "server-only";
import { supabaseServer, getMe } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import { problemText } from "../domain/problems";
import type { Sent } from "./call";

export type SavedPro = { id: string; kind: string; name: string; business_name: string | null; phone: string | null; after_hours_phone: string | null; email: string | null; city: string | null; state: string | null; notes: string | null; source: { slug: string } | null };
const MOST_SHOWN = 300;
const COLUMNS = "id,kind,name,business_name,phone,after_hours_phone,email,city,state,notes,source:profiles!providers_source_profile_id_fkey(slug)";

/** My own private list of pros, from Find a pro or typed in. */
export async function savedPros(): Promise<Loaded<SavedPro>> {
  const me = await getMe();
  if (!me) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  return loadRows<SavedPro>(sb.from("providers").select(COLUMNS).eq("created_by", me.userId).is("barn_id", null).order("kind").order("name").limit(MOST_SHOWN));
}
export async function putSavedPro(id: string | null, row: Record<string, unknown>): Promise<Sent<null>> {
  const sb = await supabaseServer();
  const { error } = id ? await sb.from("providers").update(row).eq("id", id) : await sb.from("providers").insert(row);
  return error ? { ok: false, error: problemText(error.message, error.code) } : { ok: true, data: null };
}
export async function dropSavedPro(id: string): Promise<Sent<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("providers").delete().eq("id", id);
  return error ? { ok: false, error: problemText(error.message, error.code) } : { ok: true, data: null };
}
