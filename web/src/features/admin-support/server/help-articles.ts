import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type HelpRow = { slug: string; title: string; body: string; area: string; screen_path: string | null; sort: number; search_words: string };
export type HelpAdminRow = HelpRow & { id: string; published: boolean };

/** Published articles, readable signed out. */
export async function helpList() {
  const sb = await supabaseServer();
  return loadRows<HelpRow>(sb.rpc("help_list"));
}

// help_list leaves out ids and hidden articles, so staff read the table (row security lets admins see all).
export async function allHelpArticles() {
  const sb = await supabaseServer();
  return loadRows<HelpAdminRow>(sb.from("help_articles").select("id,slug,title,body,area,screen_path,sort,published,search_words").order("sort").order("title").limit(500));
}
