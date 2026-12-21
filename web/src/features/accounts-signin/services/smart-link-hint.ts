import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Hints stay behind a signed, unexpired smart-link token and the hint rate limit. */
export async function smartLinkHint(token: string, inviteCode: string, kind: "phone" | "email"): Promise<string | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("smart_link_hint", { p_token: token, p_invite_code: inviteCode, p_kind: kind });
  if (error || typeof data !== "string" || !data) return null;
  return data;
}
