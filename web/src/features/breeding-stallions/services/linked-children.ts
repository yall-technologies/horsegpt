import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

/** The members under 18 whose linked parent I am. */
export const linkedChildren = cache(async (): Promise<string[]> => {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("my_linked_children");
  return Array.isArray(data) ? data.map(String) : [];
});
