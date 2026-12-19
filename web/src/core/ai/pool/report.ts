import "server-only";
import { supabaseService } from "@core/supabase/service";

const ERROR_MAX_CHARS = 300; // same cap as ai_accounts.last_error

// Feeds the circuit breaker: every model try reports back. Never breaks an answer; errors are only logged.
export async function reportAccount(account: string, ok: boolean, error?: string) {
  const sb = supabaseService();
  if (!sb) return;
  const { error: e } = await sb.rpc("ai_account_report", { p_account: account, p_ok: ok, p_error: error?.slice(0, ERROR_MAX_CHARS) ?? null });
  if (e) console.error("ai account report", e.message);
}
