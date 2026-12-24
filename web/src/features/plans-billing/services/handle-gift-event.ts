import "server-only";
import { giftFromSession, type GiftSession } from "../domain/gift-from-session";
import { recordGift } from "./record-gift";

/** A gift to a fundraiser counts when Stripe says it was paid, even when the giver never comes back to the app. */
export async function handleGiftEvent(event: { type: string; data: { object: Record<string, unknown> } }): Promise<string | null> {
  if (event.type !== "checkout.session.completed") return null;
  const paid = giftFromSession(event.data.object as GiftSession);
  if (!paid) return null;
  if (paid === "unpaid") return "gift_unpaid";
  const saved = await recordGift(paid);
  if (!saved.ok) throw new Error(`gift: ${saved.problem}`);
  return "gift_paid";
}
