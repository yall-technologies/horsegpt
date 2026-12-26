import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Entry } from "../domain/blocks";
import type { MadeApp, MadeData } from "../domain/made-app";
import type { MadeAppRow } from "../domain/types";

const PAGE = 200;

/** One made app as this member may see it. "draft" is for its maker: the change not shared yet. */
export async function openMadeApp(id: string, draft = false): Promise<MadeApp | null> {
  const { data, error } = await (await supabaseServer()).rpc("mini_app_open", { p_app: id, p_draft: draft });
  if (error) throw new Error(error.message);
  return (data as MadeApp | null) ?? null;
}

export async function listMadeApps(scope: "all" | "mine", words = "") {
  return loadRows<MadeAppRow>((await supabaseServer()).rpc("mini_app_list", { p_scope: scope, p_search: words || null, p_limit: PAGE }));
}

/** The member's own entries, newest first. Row security answers with theirs only. */
export async function myEntries(app: string, max = PAGE) {
  return loadRows<Entry>((await supabaseServer()).from("mini_app_entries").select("id,data,created_at,updated_at").eq("mini_app_id", app).order("created_at", { ascending: false }).limit(max));
}

export async function myMadeData() {
  return loadRows<MadeData>((await supabaseServer()).rpc("my_mini_app_data"));
}
