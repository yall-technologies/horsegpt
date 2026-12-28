import "server-only";
import { supabaseService } from "@core/supabase/service";
import { CHECKOUT_API, recordPayment, testKey } from "../data/event-pay";
import { eventPayment, type PaySession } from "../domain/event-payment";

/** Back from the card page: ask the card company itself, then save. The database keeps one row a session, so a reload changes nothing. */
export async function confirmPayment(session: string | undefined, eventId: string, payer: string): Promise<boolean> {
  const key = testKey(), svc = supabaseService();
  if (!session || !/^cs_test_[A-Za-z0-9]+$/.test(session) || !key || !svc) return false;
  try {
    const res = await fetch(`${CHECKOUT_API}/${session}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const v = eventPayment((await res.json()) as PaySession);
    if (!v.ok || v.pay.event !== eventId || v.pay.payer !== payer) return false;
    await recordPayment(svc, v.pay);
    return true;
  } catch (e) {
    console.error("[events] confirmPayment", e instanceof Error ? e.message : e);
    return false;
  }
}
