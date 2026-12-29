import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { judgeBarnPayment, type PaidSession } from "@/lib/invoices";
import { readLiveFlag } from "@core/policy/live-flag";

// Writes down a card payment on a barn or vet invoice after Stripe Checkout (TEST MODE) finishes. Called by app/api/stripe/webhook
// with the service client. The database does it in one step (invoice_card_paid): it writes the payment once per checkout, marks the
// invoice paid when nothing is owed any more, and tells the barn when the card took more or less than was owed by then.
// A refusal answers 200 (retrying the same event can't fix it); a database error throws, so the webhook answers 500 and Stripe retries.

export type BarnPaymentResult = "paid" | "duplicate" | "part" | "over" | `refused_${string}`;

export async function applyBarnInvoicePayment(svc: NonNullable<ReturnType<typeof supabaseService>>, session: PaidSession, paidOn: string): Promise<BarnPaymentResult> {
  const id = session.metadata?.invoice_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "refused_unknown_invoice";
  if (!session.id) throw new Error("invoice payment without a checkout id");
  const inv = await svc.from("client_invoices").select("id,kind,client_user_id").eq("id", id).maybeSingle();
  if (inv.error) throw new Error(`invoice read: ${inv.error.message}`);
  const facts = inv.data ? { id: inv.data.id as string, kind: inv.data.kind as "invoice" | "estimate", clientUserId: inv.data.client_user_id as string | null } : null;
  const v = judgeBarnPayment(session, facts);
  if (!v.ok) {
    console.error("barn invoice payment refused", id, v.reason, session.id);
    return `refused_${v.reason}`;
  }
  // The Owner can turn card payment off after the card page opened. Off means this checkout is not written down.
  if (!(await readLiveFlag("money_card_pay"))) return "refused_off";
  const done = await svc.rpc("invoice_card_paid", { p_invoice: id, p_cents: v.cents, p_paid_on: paidOn, p_ref: session.id });
  if (done.error) throw new Error(`invoice payment: ${done.error.message}`);
  if (done.data === "off") return "refused_off";
  return done.data as BarnPaymentResult;
}
