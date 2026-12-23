import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { said } from "../domain/parent-data-shared";

// Close and reactivate (AFF-1: closed accounts keep their spot for the window, then stay closed; the daily job removes them only if the Admin setting delete_closed_accounts is on).
export async function closeMyAccount(reason: string | null) {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("close_account", { p_reason: reason });
  return error ? { ok: false as const, error: said(error, "Your account didn't close. Try again.") } : { ok: true as const, until: String(data) };
}
