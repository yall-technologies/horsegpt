import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The name of the page a claim link is for, or null when it has none or may not be shown. */
export async function claimPageName(token: string): Promise<string | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("claim_link_page_name", { p_token: token });
  return typeof data === "string" ? data : null;
}
