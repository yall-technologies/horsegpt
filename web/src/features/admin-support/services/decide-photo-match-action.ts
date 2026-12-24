"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const DONE: Record<string, string> = {
  allow: "Allowed. The seller was told they can publish it.",
  allow_take_down: "Allowed, and the other ad is down. Both sellers were told.",
  refuse: "Kept down. The seller was told to use their own photos.",
};

/** Staff's answer for one held ad. The database checks admin again, logs the reason and tells the sellers. */
export async function decidePhotoMatchAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const [id, action, reason] = ["listing", "action", "reason"].map((k) => String(f.get(k) ?? "").trim());
  if (!id || !UUID.test(id) || !action || !(action in DONE)) return { error: "Reload the page and try again." };
  if (!reason || reason.length < await readAuditReasonMin()) return { error: "Write a reason that meets the audit reason minimum. It goes in the log." };
  const { error } = await (await supabaseServer()).rpc("admin_photo_match_decide", { p_listing: id, p_action: action, p_reason: reason });
  if (error) return { error: error.message.includes("HG_NOT_OPEN") ? "This one was already decided. Reload the list." : "That didn't save. Try again." };
  revalidatePath("/market", "layout");
  return { done: DONE[action] };
}
