import "server-only";
import { supabaseService } from "@core/supabase/service";

/** The Stripe account saved for a row. */
export async function sellerAccount(row: string): Promise<string | null> {
  const svc = supabaseService();
  if (!svc) throw new Error("no server key");
  const got = await svc.rpc("svc_seller_account", { p_row: row });
  if (got.error) throw new Error(got.error.message);
  return (got.data as string | null) ?? null;
}
