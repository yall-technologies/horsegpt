import "server-only";
import type { supabaseService } from "@core/supabase/service";

type Svc = NonNullable<ReturnType<typeof supabaseService>>;
type Ref = string | { id?: string } | null;
export type PaidPage = {
  id?: string; payment_status?: string; amount_total?: number | null; currency?: string | null;
  metadata?: Record<string, string> | null; payment_intent?: Ref; subscription?: unknown;
};
const idOf = (v: unknown): string | null => (typeof v === "string" ? v : ((v as { id?: string } | null | undefined)?.id ?? null));

/**
 * Marks a seller's card page as paid, once. Every place that records a paid page calls this after it; a page that isn't
 * a seller's is left alone. Throws when the database didn't answer, so Stripe's notice comes again.
 */
export async function sellerChargePaid(svc: Svc, page: PaidPage): Promise<void> {
  const charge = page.metadata?.seller_charge;
  if (!charge || page.payment_status !== "paid") return;
  const { data, error } = await svc.rpc("svc_seller_charge_paid", {
    p_charge: charge, p_session: page.id ?? "", p_amount: page.amount_total ?? 0, p_currency: page.currency ?? "",
    p_payment_intent: idOf(page.payment_intent), p_subscription: idOf(page.subscription),
  });
  if (error) throw new Error(`seller page paid: ${error.message}`);
  if (String(data).startsWith("refused")) console.error("seller page paid", charge, data);
}
