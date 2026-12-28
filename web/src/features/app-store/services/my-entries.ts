import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { MADE_PAGE } from "../config/store-cache";
import type { Entry } from "../domain/blocks";

/** The member's own entries, newest first. Row security answers with theirs only. */
export async function myEntries(app: string, max = MADE_PAGE) {
  return loadRows<Entry>((await supabaseServer()).from("mini_app_entries").select("id,data,created_at,updated_at").eq("mini_app_id", app).order("created_at", { ascending: false }).limit(max));
}
