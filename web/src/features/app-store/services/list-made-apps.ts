import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { MADE_PAGE } from "../config/store-cache";
import type { MadeAppRow } from "../domain/types";

export async function listMadeApps(scope: "all" | "mine", words = "") {
  return loadRows<MadeAppRow>((await supabaseServer()).rpc("mini_app_list", { p_scope: scope, p_search: words || null, p_limit: MADE_PAGE }));
}
