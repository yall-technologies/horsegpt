import "server-only";
import { supabaseService } from "@core/supabase/service";

/** The Stripe account saved for a row. */
export async function sellerAccount(row: string): Promise<string | null> {
  const got = await supabaseService()?.rpc("svc_seller_account", { p_row: row });
  if (!got || got.error) throw new Error(got?.error?.message ?? "no server key");
  return (got.data as string | null) ?? null;
}
