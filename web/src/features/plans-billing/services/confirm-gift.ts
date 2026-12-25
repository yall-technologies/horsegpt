import "server-only";
import { supabaseService } from "@core/supabase/service";
import { giftIsPaid } from "../domain/gift-is-paid";
import { getGiftCheckout } from "./get-gift-checkout";

/** Asks Stripe about the session, then marks the gift paid. Only the server may mark one. False: not paid, or not known yet. */
export async function confirmGift(gift: { id: string; amount_cents: number }, session: string): Promise<boolean> {
  const svc = supabaseService();
  if (!svc || !giftIsPaid(await getGiftCheckout(session), session, gift)) return false;
  const { data, error } = await svc.rpc("donation_confirm", { p_donation: gift.id, p_session: session });
  if (error) console.error("[gift] donation_confirm:", error.message);
  return Boolean(data);
}
