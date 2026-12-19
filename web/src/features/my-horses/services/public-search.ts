import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SearchHit } from "./public-reads";

// Public search: horses whose owners left them Public, by name or barn name.
export async function publicSearch(words: string): Promise<SearchHit[]> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("public_horse_search", { p_words: words });
  return (data ?? []) as SearchHit[];
}
