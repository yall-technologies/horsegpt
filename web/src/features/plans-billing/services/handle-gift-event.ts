import "server-only";
import { giftFromSession, type GiftSession } from "../domain/gift-from-session";
import { supabaseService } from "@core/supabase/service";
import { recordGift } from "./record-gift";

/** A gift to a fundraiser counts when Stripe says it was paid, even when the giver never comes back to the app. */
export async function handleGiftEvent(event: { type: string; data: { object: Record<string, unknown> } }): Promise<string | null> {
  if (event.type === "charge.refunded") return giftRefunded(event.data.object);
  if (event.type !== "checkout.session.completed") return null;
  const paid = giftFromSession(event.data.object as GiftSession);
  if (!paid) return null;
  if (paid === "unpaid") return "gift_unpaid";
  const saved = await recordGift(paid);
  if (!saved.ok) throw new Error(`gift: ${saved.problem}`);
  return "gift_paid";
}

/** A gift given back in full stops counting, also when the refund was made on Stripe's own screen. */
async function giftRefunded(charge: Record<string, unknown>): Promise<string | null> {
  if (charge.refunded !== true || typeof charge.payment_intent !== "string") return null;
  const svc = supabaseService();
  if (!svc) throw new Error("gift refund: not configured");
  const { data, error } = await svc.rpc("svc_gift_refunded", { p_intent: charge.payment_intent });
  if (error) throw new Error(`gift refund: ${error.message}`);
  return data === true ? "gift_refunded" : null;
}
