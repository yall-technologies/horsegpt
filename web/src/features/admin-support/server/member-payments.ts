import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type MemberPayment = {
  kind: "plan" | "ticket" | "lesson" | "gift"; id: string; title: string; paid_cents: number; left_cents: number; currency: string; paid_at: string | null;
  can_refund: boolean; refund_id: string | null; refund_status: string | null;
};

/** Everything a member has paid on HorseGPT, newest first, with what can still be given back. */
export async function memberPayments(userId: string) {
  const sb = await supabaseServer();
  return loadRows<MemberPayment>(sb.rpc("admin_member_payments", { p_user: userId }));
}
