import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { payoutReport } from "../domain/payout-event";

type Service = NonNullable<ReturnType<typeof supabaseService>>;

/** Saves how a payout ended and tells the member when it failed. Other notices are left alone. */
export async function savePayoutReport(svc: Service, event: { type: string; data: { object: Record<string, unknown> } }): Promise<void> {
  const report = payoutReport(event.type, event.data.object);
  if (!report) return;
  const { error } = await svc.rpc("svc_payout_result", {
    p_provider: "stripe", p_ref: report.ref, p_outcome: report.outcome, p_reason: report.reason, p_payout: report.payoutId,
  });
  if (error) throw new Error(error.message);
}
