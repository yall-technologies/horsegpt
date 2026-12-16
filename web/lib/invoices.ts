// Invoices for barns and vets: totals, plain-words status, the Stripe Checkout request (TEST MODE), and the check the
// webhook runs before it marks an invoice paid. Pure functions with no imports, so the unit tests can run them.
// Backend tables: client_invoices (status draft | sent | paid | overdue | void) and invoice_lines (amount_cents is
// qty x unit_cents, worked out by the database).

export type Line = { id?: string; description: string; qty: number; unitCents: number; cents: number; animalId: string | null; sourceKind: string; careRecordId: string | null };
export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue" | "void";

export const STATUS_WORDS: Record<InvoiceStatus, string> = { draft: "Draft", sent: "Sent", paid: "Paid", overdue: "Overdue", void: "Cancelled" };

export const money = (cents: number) =>
  `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "120", "$120.50", "1,200.5" -> cents. null when it is not a money amount above zero. */
export function parseCents(s: string): number | null {
  const t = s.replace(/[\s$,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * 100);
  return c > 0 && c <= 100_000_000 ? c : null;
}

export const invoiceTotal = (lines: { cents: number }[]) => lines.reduce((n, l) => n + l.cents, 0);

/** Open = the client still owes it. */
export const isOpen = (status: string) => status === "sent" || status === "overdue";

/** The words for one invoice: "Due Jan 5", "Overdue since Jan 5", "Paid Jan 6". Dates are YYYY-MM-DD. */
export function dueWords(i: { status: string; dueOn: string | null; paidOn: string | null }, today: string, fmt: (ymd: string) => string): string {
  if (i.status === "paid") return i.paidOn ? `Paid ${fmt(i.paidOn)}` : "Paid";
  if (i.status === "void") return "Cancelled";
  if (i.status === "draft") return "Not sent yet";
  if (!i.dueOn) return "No due date";
  return i.dueOn < today ? `Overdue since ${fmt(i.dueOn)}` : `Due ${fmt(i.dueOn)}`;
}

/** What the invoice shows as: a sent invoice past its due date reads "overdue" even before anyone changes the status. */
export const shownStatus = (status: string, dueOn: string | null, today: string): InvoiceStatus => {
  const s = (["draft", "sent", "paid", "overdue", "void"].includes(status) ? status : "draft") as InvoiceStatus;
  return s === "sent" && dueOn && dueOn < today ? "overdue" : s;
};

// ---------------------------------------------------------------- Stripe Checkout request

export type CheckoutInvoice = { id: string; number: string | null; clientUserId: string; barnName: string; lines: Line[] };

/**
 * Parameters for POST /v1/checkout/sessions (mode "payment", USD). One Stripe line per invoice line. Stripe cannot take a
 * negative line, so an invoice with a credit goes as one line for the whole amount. Metadata says which invoice it pays.
 * Returns null when there is nothing to pay (the total is not above zero).
 */
export function barnCheckoutParams(inv: CheckoutInvoice, urls: { success: string; cancel: string }): Record<string, unknown> | null {
  const total = invoiceTotal(inv.lines);
  if (!(total > 0)) return null;
  const label = inv.number ? `Invoice ${inv.number}` : "Invoice";
  const allPositive = inv.lines.length > 0 && inv.lines.every((l) => l.cents > 0);
  const line_items = allPositive
    ? inv.lines.map((l) => ({ quantity: 1, price_data: { currency: "usd", unit_amount: l.cents, product_data: { name: l.description.slice(0, 120) } } }))
    : [{ quantity: 1, price_data: { currency: "usd", unit_amount: total, product_data: { name: `${label} from ${inv.barnName}`.slice(0, 120) } } }];
  const meta = { kind: "barn_invoice", invoice_id: inv.id, client_user_id: inv.clientUserId };
  return {
    mode: "payment",
    line_items,
    client_reference_id: inv.id,
    metadata: meta,
    payment_intent_data: { metadata: meta, description: `${label} from ${inv.barnName}`.slice(0, 200) },
    success_url: urls.success,
    cancel_url: urls.cancel,
  };
}

// ---------------------------------------------------------------- webhook check

export type PaidSession = {
  id?: string; mode?: string; payment_status?: string; amount_total?: number | null; currency?: string | null; livemode?: boolean;
  metadata?: Record<string, string> | null;
};
export type InvoiceFacts = { id: string; status: string; clientUserId: string; totalCents: number };
export type Verdict =
  | { ok: true; action: "mark_paid" }
  | { ok: true; action: "already_paid" }
  | { ok: false; reason: "not_barn_invoice" | "not_paid" | "live_mode" | "unknown_invoice" | "wrong_client" | "amount_mismatch" | "not_open" };

export const isBarnInvoiceSession = (s: PaidSession | null | undefined) => s?.metadata?.kind === "barn_invoice" && Boolean(s.metadata.invoice_id);

/**
 * Decide what a finished Checkout means for the invoice. Pays only when Stripe says the money arrived, in test mode, in USD, for
 * exactly the invoice total we hold now, from the client the invoice was made out to. Paying twice (a repeated webhook) is "already_paid".
 */
export function judgeBarnPayment(s: PaidSession, inv: InvoiceFacts | null): Verdict {
  if (!isBarnInvoiceSession(s)) return { ok: false, reason: "not_barn_invoice" };
  if (s.livemode) return { ok: false, reason: "live_mode" };
  if (s.payment_status !== "paid") return { ok: false, reason: "not_paid" };
  if (!inv || inv.id !== s.metadata!.invoice_id) return { ok: false, reason: "unknown_invoice" };
  if (s.metadata!.client_user_id && s.metadata!.client_user_id !== inv.clientUserId) return { ok: false, reason: "wrong_client" };
  if (String(s.currency ?? "").toLowerCase() !== "usd" || !Number.isInteger(s.amount_total) || s.amount_total !== inv.totalCents) {
    return { ok: false, reason: "amount_mismatch" };
  }
  if (inv.status === "paid") return { ok: true, action: "already_paid" };
  if (inv.status !== "sent" && inv.status !== "overdue") return { ok: false, reason: "not_open" };
  return { ok: true, action: "mark_paid" };
}

// ---------------------------------------------------------------- a vet's bill

export type BillPick = { recordId: string; animalId: string; description: string; cents: number };

/** invoice_lines rows for the visits a vet bills: one line each, tied to its care record (source_kind "care"). */
export const careLineRows = (invoiceId: string, picks: BillPick[]) =>
  picks.map((p) => ({ invoice_id: invoiceId, animal_id: p.animalId, description: p.description.slice(0, 200), qty: 1, unit_cents: p.cents, source_kind: "care", care_record_id: p.recordId }));
