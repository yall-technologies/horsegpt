"use server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const DONE: Record<string, string> = {
  clear: "Marked as fine. The bid stands.",
  stop: "The lot is stopped. The seller and every bidder on it were told.",
};

/** Staff's answer for one flagged bid. The database checks admin again, logs the reason and tells people when a lot is stopped. */
export async function decideBidFlagAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const [id, action, reason] = ["flag", "action", "reason"].map((k) => String(f.get(k) ?? "").trim());
  if (!id || !UUID.test(id) || !action || !(action in DONE)) return { error: "Reload the page and try again." };
  if (!reason || reason.length < await readAuditReasonMin()) return { error: "Write a reason that meets the audit reason minimum. It goes in the log." };
  const { error } = await (await supabaseServer()).rpc("admin_bid_flag_decide", { p_flag: id, p_action: action, p_reason: reason });
  if (error) return { error: error.message.includes("HG_NOT_OPEN") ? "This one was already decided. Reload the list." : "That didn't save. Try again." };
  // The card keeps showing the answer; it leaves the list on the next visit.
  return { done: DONE[action] };
}
