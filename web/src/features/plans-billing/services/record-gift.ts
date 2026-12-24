import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { PaidGift } from "../domain/gift-from-session";

/** Counts a paid gift once. The notice from Stripe and the thank-you page both call it; the database checks the amount. */
export async function recordGift(paid: PaidGift): Promise<{ ok: boolean; problem?: string }> {
  const svc = supabaseService();
  if (!svc) return { ok: false, problem: "not configured" };
  const { error } = await svc.rpc("donation_confirm", { p_donation: paid.gift, p_session: paid.session, p_amount: paid.cents, p_intent: paid.intent ?? null });
  return error ? { ok: false, problem: error.message } : { ok: true };
}
