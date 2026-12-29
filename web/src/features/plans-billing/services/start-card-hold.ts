import "server-only";
import { cardHoldParams } from "../domain/card-hold";
import { payments } from "./payments";

/** Opens Stripe's page for a card hold (TEST MODE only). Returns null when card checks aren't switched on or Stripe didn't answer. */
export async function startCardHold(o: Parameters<typeof cardHoldParams>[0]): Promise<string | null> {
  if (!payments().ready()) return null;
  try {
    return (await payments().openCheckout(cardHoldParams(o))).url;
  } catch (e) {
    console.error("auction.hold start", e instanceof Error ? e.message : e);
    return null;
  }
}
