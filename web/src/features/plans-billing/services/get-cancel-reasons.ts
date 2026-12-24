import "server-only";
import { supabaseServer } from "@core/supabase/server";

export type CancelReason = { reason: string; people: number; notes: string[] };
const DAYS = 365;

/** Admin only: why people cancelled in the last year. */
export async function getCancelReasons(): Promise<{ rows: CancelReason[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_cancel_reasons", { p_days: DAYS });
  return { rows: (data ?? []) as CancelReason[], error: error ? "Cancel reasons couldn't load." : null };
}
