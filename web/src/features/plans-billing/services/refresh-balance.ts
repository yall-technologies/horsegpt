import "server-only";
import { supabaseService } from "@core/supabase/service";
import { cashPartner } from "./cash-partner";

/** Copies the member's balance from the partner. When it can't be reached, the last copy stays, with its time on the screen. */
export async function refreshBalance(userId: string): Promise<void> {
  const partner = cashPartner();
  const svc = partner && supabaseService();
  if (!partner || !svc) return;
  const { data } = await svc.rpc("cash_account", { p_user: userId });
  const account = data as string | null;
  if (!account) return;
  const cents = await partner.balance(account).catch(() => null);
  if (cents !== null) await svc.rpc("cash_balance_save", { p_user: userId, p_account: account, p_cents: cents });
}
