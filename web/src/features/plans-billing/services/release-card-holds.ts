import "server-only";
import { supabaseService } from "@core/supabase/service";
import { payments } from "./payments";

const BATCH = 20;

/** Lets go of card holds for sales that are over, and holds that ran out. */
export async function releaseCardHolds(): Promise<void> {
  const svc = supabaseService();
  if (!svc || !payments().ready()) return;
  const { data } = await svc.rpc("svc_auction_holds_due", { p_limit: BATCH });
  for (const { payment_intent_id: id } of (data ?? []) as { payment_intent_id: string }[]) {
    try {
      if (await payments().releaseHold(id)) await svc.rpc("svc_auction_hold_released", { p_payment_intent: id });
    } catch (e) {
      console.error("auction.hold release", e instanceof Error ? e.message : e);
    }
  }
}
