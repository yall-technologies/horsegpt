import "server-only";
import { supabaseService } from "@core/supabase/service";

/** The Stripe account saved for a row. With `by`, only if that person opened it: nobody is ever sent to somebody else's account. */
export async function sellerAccount(row: string, by?: string): Promise<string | null> {
  const svc = supabaseService();
  if (!svc) throw new Error("no server key");
  const got = await svc.rpc("svc_seller_account", { p_row: row, p_by: by ?? null });
  if (got.error) throw new Error(got.error.message);
  return (got.data as string | null) ?? null;
}
