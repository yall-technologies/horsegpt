import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { SourceRow } from "../domain/source-row";

/** Every outside source records come from, on or off. */
export async function listSources() {
  const sb = await supabaseServer();
  return loadRows<SourceRow>(sb.from("data_sources").select("id, name, killed, killed_at, match_hosts").order("name"));
}
