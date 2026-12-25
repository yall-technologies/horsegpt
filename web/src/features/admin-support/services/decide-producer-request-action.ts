"use server";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { isAdminNow } from "../server/admin";
import type { FormState } from "../components/reason-form";

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Staff's answer to a member who wants to run events, or says an event is theirs. The database checks admin again, logs it and tells the member. */
export async function decideProducerRequestAction(_: FormState, f: FormData): Promise<FormState> {
  if (!(await isAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const [id, kind, action, reason] = ["request", "kind", "action", "reason"].map((k) => String(f.get(k) ?? "").trim());
  if (!id || !UUID.test(id) || !["producer", "event"].includes(kind ?? "") || !["approve", "reject"].includes(action ?? "")) return { error: "Reload the page and try again." };
  if (!reason || reason.length < await readAuditReasonMin()) return { error: "Write a reason that meets the audit reason minimum. The member sees it if you turn them down." };
  const sb = await supabaseServer();
  const approve = action === "approve";
  const { error } = await (kind === "producer"
    ? sb.rpc("admin_decide_producer", { p_app: id, p_approve: approve, p_note: reason })
    : sb.rpc("admin_decide_event_claim", { p_claim: id, p_approve: approve, p_note: reason }));
  if (error) return { error: error.message.includes("HG_NOT_PENDING") ? "This one was already decided. Reload the list." : "That didn't save. Try again." };
  // The card keeps showing the answer; it leaves the list on the next visit.
  return { done: approve ? "Approved. They were told." : "Turned down. They were told why." };
}
