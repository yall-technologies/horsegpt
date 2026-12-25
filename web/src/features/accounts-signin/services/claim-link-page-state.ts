import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type ClaimLinkState = { name: string | null; pageId: string | null; state: "open" | "mine" | "closed" | "busy" };

const STATES = ["open", "mine", "busy"] as const;
const TOKEN_MAX = 80;

/** The page a claim link is for: its name when it may be shown, and whether it can still be claimed. One call is one opening. */
export async function claimLinkPageState(token: string): Promise<ClaimLinkState> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("claim_link_page", { p_token: decodeURIComponent(token).trim().slice(0, TOKEN_MAX) });
  if (error) console.error("[claims] link page:", error.message);
  const row = Array.isArray(data) ? data[0] : null;
  return { name: row?.page_name ?? null, pageId: row?.page_id ?? null, state: STATES.find((s) => s === row?.state) ?? "closed" };
}
