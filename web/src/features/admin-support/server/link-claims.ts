import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type LinkClaim = {
  id: string; page_name: string; page_type: string; claimant_name: string | null; member_no: number | null;
  invited_by_name: string | null; status: string; decision_note: string | null; created_at: string;
};

/** Claims that came by another member's link, or null when they can't be read. */
export async function linkClaims(status: string): Promise<LinkClaim[] | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_link_claims", { p_status: status });
  if (error) console.error("[claims] link claims:", error.message);
  return error ? null : (data ?? []) as LinkClaim[];
}
