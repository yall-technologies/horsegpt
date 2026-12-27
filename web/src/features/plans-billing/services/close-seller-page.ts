import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { stripe } from "./stripe-request";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;
export type SellerPageState = { id: string; url?: string | null; status?: string | null };

/**
 * Closes a card page at Stripe, so nobody can pay on it any more. False: it was paid first, so it stays and Stripe's notice records it.
 * Throws when Stripe or the database didn't answer; the page is still listed then, so the next try finds it.
 */
export async function closeSellerPage(svc: Svc, charge: string, session: string): Promise<boolean> {
  try {
    await stripe("POST", `/checkout/sessions/${session}/expire`);
  } catch (e) {
    const { status } = await stripe<SellerPageState>("GET", `/checkout/sessions/${session}`);
    if (status === "complete") return false;
    if (status !== "expired") throw e;
  }
  const done = await svc.rpc("svc_seller_charge_closed", { p_charge: charge });
  if (done.error) throw new Error(`seller page closed: ${done.error.message}`);
  return true;
}
