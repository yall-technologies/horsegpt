import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type EmptySearch = { words: string; place: string; members: number; this_week: number; weeks: number; last_at: string };

// Words members searched for and nobody found, most asked first. The database lets only admins read them.
export async function emptySearches(weeks: number, limit: number) {
  const sb = await supabaseServer();
  return loadRows<EmptySearch>(sb.rpc("admin_empty_searches", { p_weeks: weeks, p_limit: limit }));
}
