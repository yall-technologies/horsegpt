import "server-only";
import { supabaseService } from "@core/supabase/service";

type Row = { label: string; base_url: string; runs_on: "own" | "cloud" };
export type AccountSeat = Row & { key: string };

/** One saved account with its key, for the server only. The address is the saved one, never one the browser sent:
 *  a key goes nowhere but the address it was saved for. */
export async function accountSeat(account: string): Promise<AccountSeat | { reason: string }> {
  const svc = supabaseService();
  if (!svc) return { reason: "The server key isn't set." };
  const [row, secret] = await Promise.all([
    svc.from("ai_accounts").select("label, base_url, runs_on").eq("id", account).maybeSingle(), svc.rpc("ai_account_secret", { p_account: account })]);
  if (!row.data) return { reason: "That account can't be found. Reload the page." };
  if (typeof secret.data !== "string" || !secret.data) return { reason: "Save this account's key first." };
  return { ...(row.data as Row), key: secret.data };
}
