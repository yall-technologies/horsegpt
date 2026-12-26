import "server-only";
import type { supabaseService } from "@core/supabase/service";
import { invoiceTotal, judgeBarnPayment, type PaidSession } from "@/lib/invoices";

// Marks a barn or vet invoice paid after Stripe Checkout (TEST MODE) finishes. Called by app/api/stripe/webhook with the
// service client (schema horsegpt; service_role has the table grants). Safe to run twice for the same event: the update only
// touches an invoice that is still sent or overdue, and a second run answers "duplicate". It pays only when the amount
// Stripe took equals what is still owed now (invoice_lines minus invoice_payments), so an edited or part-paid invoice can't be
// paid at the old price. Marking it paid writes the card payment row (database trigger). An estimate is refused.
// A refusal answers 200 (retrying the same event can't fix it); a database error throws, so the webhook answers 500 and Stripe retries.

export type BarnPaymentResult = "paid" | "duplicate" | `refused_${string}`;

export async function applyBarnInvoicePayment(svc: NonNullable<ReturnType<typeof supabaseService>>, session: PaidSession, paidOn: string): Promise<BarnPaymentResult> {
  const id = session.metadata?.invoice_id ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return "refused_unknown_invoice";
  const inv = await svc.from("client_invoices").select("id,kind,status,client_user_id").eq("id", id).maybeSingle();
  if (inv.error) throw new Error(`invoice read: ${inv.error.message}`);
  const lines = await svc.from("invoice_lines").select("amount_cents").eq("invoice_id", id);
  if (lines.error) throw new Error(`lines read: ${lines.error.message}`);
  const paid = await svc.from("invoice_payments").select("amount_cents").eq("invoice_id", id);
  if (paid.error) throw new Error(`payments read: ${paid.error.message}`);
  const sum = (rows: unknown[] | null) => invoiceTotal(((rows ?? []) as { amount_cents: number | string }[]).map((l) => ({ cents: Number(l.amount_cents) })));
  const facts = inv.data
    ? { id: inv.data.id as string, kind: inv.data.kind as "invoice" | "estimate", status: inv.data.status as string, clientUserId: inv.data.client_user_id as string | null, totalCents: sum(lines.data), paidCents: sum(paid.data) }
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
