import "server-only";
import { supabaseService } from "@core/supabase/service";
import { noteOf, sellerStatus, type StripeAccount } from "../domain/seller-state";
import { StripeError } from "../domain/stripe-error";
import { closeStoppedSales } from "./close-stopped-sales";
import { stripe } from "./stripe-request";

/** Stripe's word for an account that isn't connected to us any more. */
const GONE = "account_invalid";

/**
 * Asks Stripe about a seller's account and keeps the answer. The time is taken before asking, so of two answers
 * the newer question wins. A seller who stops being cleared has their open card pages closed. Throws when Stripe or the database didn't answer; what was kept before then stays.
 */
export async function syncSeller(account: string): Promise<void> {
  const svc = supabaseService();
  if (!svc) throw new Error("no server key");
  const asked = new Date().toISOString();
  let note: ReturnType<typeof noteOf> = null;
  let now;
  try {
    const found = await stripe<StripeAccount>("GET", `/accounts/${account}`);
    note = noteOf(found);
    now = sellerStatus(found);
  } catch (e) {
    if (!(e instanceof StripeError) || e.code !== GONE) throw e;
    now = { state: "blocked", needs: [], due: null, reason: "not_connected" };
  }
  const kept = await svc.rpc("svc_seller_status", {
    p_account: account, p_row: note?.row ?? null, p_by: note?.by ?? null, p_state: now.state, p_needs: now.needs, p_due: now.due, p_asked: asked, p_reason: now.reason,
  });
  if (kept.error) throw new Error(kept.error.message);
  if (now.state !== "ready") await closeStoppedSales(svc);
}
