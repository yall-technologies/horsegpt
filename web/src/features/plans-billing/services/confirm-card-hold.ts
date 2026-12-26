import "server-only";
import { supabaseService } from "@core/supabase/service";
import { heldCard, type HoldSession } from "../domain/card-hold";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";

/** Asks Stripe itself whether this Checkout held the card, and records it for the member it was made for. Safe to repeat. */
export async function confirmCardHold(sessionId: string): Promise<boolean> {
  const svc = supabaseService();
  if (!svc || !stripeReady() || !/^cs_[A-Za-z0-9_]{6,200}$/.test(sessionId)) return false;
  const held = heldCard(await stripe<HoldSession>("GET", `/checkout/sessions/${sessionId}`, { expand: ["payment_intent"] }));
  if (!held) return false;
  const { error } = await svc.rpc("svc_auction_hold_save", { p_user: held.userId, p_auction: held.auctionId, p_payment_intent: held.paymentIntent, p_cents: held.cents });
  if (error) throw new Error(`svc_auction_hold_save: ${error.message}`);
  return true;
}
