import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { invoiceTotal, judgeBarnPayment, type PaidSession } from "@/lib/invoices";
import { sellerChargePaid, type PaidPage } from "./seller-charge-paid";

// Marks a barn or vet invoice paid after Stripe Checkout (TEST MODE) finishes. Called by app/api/stripe/webhook with the
// service client (schema horsegpt; service_role has the table grants). Safe to run twice for the same event: the update only
// touches an invoice that is still sent or overdue, and a second run answers "duplicate". It pays only when the amount
// Stripe took equals the invoice total we hold now (sum of invoice_lines), so an edited invoice can't be paid at the old price.
// A refusal answers 200 (retrying the same event can't fix it); a database error throws, so the webhook answers 500 and Stripe retries.

export type BarnPaymentResult = "paid" | "duplicate" | `refused_${string}`;

type Svc = NonNullable<ReturnType<typeof supabaseService>>;

export async function applyBarnInvoicePayment(svc: Svc, session: PaidSession, paidOn: string): Promise<BarnPaymentResult> {
  const result = await markBillPaid(svc, session, paidOn);
  // Also when the bill itself is refused (it changed, or was cancelled, while the page was open): the barn's account got the money.
  await sellerChargePaid(svc, session as PaidPage);
  return result;
}

async function markBillPaid(svc: Svc, session: PaidSession, paidOn: string): Promise<BarnPaymentResult> {
  const id = session.metadata?.invoice_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "refused_unknown_invoice";
  const inv = await svc.from("client_invoices").select("id,status,client_user_id").eq("id", id).maybeSingle();
  if (inv.error) throw new Error(`invoice read: ${inv.error.message}`);
  const lines = await svc.from("invoice_lines").select("amount_cents").eq("invoice_id", id);
  if (lines.error) throw new Error(`lines read: ${lines.error.message}`);
  const facts = inv.data
    ? { id: inv.data.id as string, status: inv.data.status as string, clientUserId: inv.data.client_user_id as string, totalCents: invoiceTotal((lines.data ?? []).map((l) => ({ cents: Number((l as { amount_cents: number | string }).amount_cents) }))) }
    : null;
  const v = judgeBarnPayment(session, facts);
  if (!v.ok) {
    console.error("barn invoice payment refused", id, v.reason, session.id);
    return `refused_${v.reason}`;
  }
  if (v.action === "already_paid") return "duplicate";
  const upd = await svc.from("client_invoices").update({ status: "paid", paid_on: paidOn }).eq("id", id).in("status", ["sent", "overdue"]).select("id");
  if (upd.error) throw new Error(`invoice update: ${upd.error.message}`);
  if (!upd.data?.length) return "duplicate"; // another delivery got there first
  // The due-date item on the client's calendar is done. Best effort: the invoice is already paid.
  const ev = await svc.from("calendar_events").update({ status: "done", done_at: new Date().toISOString() }).eq("source_table", "client_invoices").eq("source_id", id).eq("status", "open");
  if (ev.error) console.error("barn invoice calendar item", id, ev.error.message);
  return "paid";
}
