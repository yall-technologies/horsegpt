import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { PlanAction } from "../domain/plan-change";

type Row = { stripe_subscription_id: string; resumes_at?: string | null };

/** The member's own database door for each change: it checks they pay for the plan and that the change is allowed. */
export async function askPlanDoor(a: PlanAction): Promise<{ row: Row | null; error: string | null }> {
  const sb = await supabaseServer();
  const res = a.action === "cancel" ? await sb.rpc("billing_request_cancel", { p_reason: a.reason, p_comment: a.comment })
    : a.action === "keep" ? await sb.rpc("billing_request_resume")
    : await sb.rpc("billing_request_break", { p_months: a.action === "break" ? a.months : 0 });
  if (res.error) return { row: null, error: res.error.message };
  return { row: ((res.data ?? []) as Row[])[0] ?? null, error: null };
}
