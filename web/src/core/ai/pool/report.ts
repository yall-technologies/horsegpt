import "server-only";
import { supabaseService } from "@core/supabase/service";

// Feeds the circuit breaker: every model try reports back. Never breaks an answer; errors are only logged.
export async function reportAccount(account: string, ok: boolean, error?: string) {
  const sb = supabaseService();
  if (!sb) return;
  const { error: e } = await sb.rpc("ai_account_report", { p_account: account, p_ok: ok, p_error: error?.slice(0, 300) ?? null });
  if (e) console.error("ai account report", e.message);
}
