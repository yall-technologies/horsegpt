import "server-only";
import { supabaseService } from "@core/supabase/service";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";

const BATCH = 20;

async function letGo(paymentIntent: string): Promise<boolean> {
  try {
    await stripe("POST", `/payment_intents/${paymentIntent}/cancel`, {}, `hg-hold-release-${paymentIntent}`);
    return true;
  } catch {
    // Already let go (the bank's 7 days ran out, or another visit did it).
    return (await stripe<{ status: string }>("GET", `/payment_intents/${paymentIntent}`)).status === "canceled";
  }
}

/** Lets go of card holds for sales that are over, and holds that ran out. */
export async function releaseCardHolds(): Promise<void> {
  const svc = supabaseService();
  if (!svc || !stripeReady()) return;
  const { data } = await svc.rpc("svc_auction_holds_due", { p_limit: BATCH });
  for (const { payment_intent_id: id } of (data ?? []) as { payment_intent_id: string }[]) {
    try {
      if (await letGo(id)) await svc.rpc("svc_auction_hold_released", { p_payment_intent: id });
    } catch (e) {
      console.error("auction.hold release", e instanceof Error ? e.message : e);
    }
  }
}
