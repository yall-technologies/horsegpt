import "server-only";
import { supabaseService } from "@core/supabase/service";
import { giftIsPaid } from "../domain/gift-is-paid";
import { getGiftCheckout } from "./get-gift-checkout";
import { sellerChargePaid } from "./seller-charge-paid";

/** Asks Stripe about the session, then marks the gift paid. Only the server may mark one. False: not paid, or not known yet. */
export async function confirmGift(gift: { id: string; amount_cents: number }, session: string): Promise<boolean> {
  const svc = supabaseService();
  const page = await getGiftCheckout(session);
  if (!svc || !page || !giftIsPaid(page, session, gift)) return false;
  // First, because a gift that is marked paid is never checked again. Not kept: the giver sees "check again".
  try { await sellerChargePaid(svc, page); } catch (e) { console.error("[gift]", e instanceof Error ? e.message : e); return false; }
  const { data, error } = await svc.rpc("donation_confirm", { p_donation: gift.id, p_session: session });
  if (error) console.error("[gift] donation_confirm:", error.message);
  return Boolean(data);
}
