import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
type Write = { ok: true } | { ok: false; error: string };

/** Shares of horses a member answers for, themselves or through a business page they own (admin_member_shares). */
export type MemberShare = { tie_id: string; animal_id: string; horse: string; page_name: string | null; share_pct: number | null; sale_waits: boolean };
export async function memberShares(userId: string) {
  const sb = await supabaseServer();
  return loadRows<MemberShare>(sb.rpc("admin_member_shares", { p_user: userId }));
}

/** Takes one share off a horse. The database refuses it unless the member's account is closed or banned, and logs the reason. */
export async function endShare(tie: string, reason: string): Promise<Write> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_end_share", { p_tie: tie, p_reason: reason });
  if (!error) return { ok: true };
  if (/HG_NOT_FOUND/.test(error.message)) return { ok: false, error: "This share is already off the horse. Reload the page." };
  if (/HG_NOT_ALLOWED/.test(error.message)) return { ok: false, error: "This member's account is open or only on hold, so their share stays. Nothing changed." };
  return { ok: false, error: "That didn't save. Nothing changed. Try again." };
}
