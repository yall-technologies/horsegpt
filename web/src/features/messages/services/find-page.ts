import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { readLiveFlag } from "@core/policy/live-flag";

/** The page behind a link, when members can write to pages. */
export async function pageToWriteTo(slug: string | undefined): Promise<{ id: string; name: string } | null> {
  if (!slug || !(await readLiveFlag("page_messages"))) return null;
  const { data } = await (await supabaseServer()).from("profiles").select("id,name").eq("slug", slug).maybeSingle();
  return data as { id: string; name: string } | null;
}
