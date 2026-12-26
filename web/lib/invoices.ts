// Invoices for barns and vets: totals, plain-words status, the Stripe Checkout request (TEST MODE), and the check the
// webhook runs before it marks an invoice paid. Pure functions with no imports, so the unit tests can run them.
// Backend tables: client_invoices (kind invoice | estimate; status draft | sent | paid | overdue | void), invoice_lines
// (amount_cents is qty x unit_cents, worked out by the database) and invoice_payments (part or whole). What is still owed is
// the lines minus the payments. An estimate is never paid: the client only says yes or no.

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

/** What is still owed: the lines minus what was already paid, never below zero. */
export const balanceCents = (i: { totalCents: number; paidCents: number }) => Math.max(0, i.totalCents - i.paidCents);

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

export type CheckoutInvoice = { id: string; kind: "invoice" | "estimate"; number: string | null; clientUserId: string; barnName: string; lines: Line[]; paidCents: number };

/**
 * Parameters for POST /v1/checkout/sessions (mode "payment", USD). One Stripe line per invoice line. Stripe cannot take a
 * negative line, so an invoice with a credit goes as one line for the whole amount, and a part-paid one as one line for
 * what is still owed. Metadata says which invoice it pays. Returns null for an estimate or when nothing is owed.
 */
export function barnCheckoutParams(inv: CheckoutInvoice, urls: { success: string; cancel: string }): Record<string, unknown> | null {
  const owed = balanceCents({ totalCents: invoiceTotal(inv.lines), paidCents: inv.paidCents });
  if (inv.kind === "estimate" || !(owed > 0)) return null;
  const label = inv.number ? `Invoice ${inv.number}` : "Invoice";
  const item = (cents: number, name: string) => ({ quantity: 1, price_data: { currency: "usd", unit_amount: cents, product_data: { name: name.slice(0, 120) } } });
  const allPositive = inv.lines.length > 0 && inv.lines.every((l) => l.cents > 0);
  const line_items = inv.paidCents > 0 ? [item(owed, `Still owed on ${inv.number ? `invoice ${inv.number}` : "your invoice"}`)]
    : allPositive ? inv.lines.map((l) => item(l.cents, l.description))
      : [item(owed, `${label} from ${inv.barnName}`)];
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
export type InvoiceFacts = { id: string; kind: "invoice" | "estimate"; status: string; clientUserId: string | null; totalCents: number; paidCents: number };
export type Verdict =
  | { ok: true; action: "mark_paid" }
  | { ok: true; action: "already_paid" }
  | { ok: false; reason: "not_barn_invoice" | "not_paid" | "live_mode" | "unknown_invoice" | "wrong_client" | "estimate" | "amount_mismatch" | "not_open" };

export const isBarnInvoiceSession = (s: PaidSession | null | undefined) => s?.metadata?.kind === "barn_invoice" && Boolean(s.metadata.invoice_id);

/**
 * Decide what a finished Checkout means for the invoice. Pays only when Stripe says the money arrived, in test mode, in USD, for
 * exactly what is still owed on it now, from the client the invoice was made out to. An estimate is never paid. A repeated webhook
 * on a paid invoice is "already_paid" (nothing is owed by then, so that is checked before the amount).
 */
export function judgeBarnPayment(s: PaidSession, inv: InvoiceFacts | null): Verdict {
  if (!isBarnInvoiceSession(s)) return { ok: false, reason: "not_barn_invoice" };
  if (s.livemode) return { ok: false, reason: "live_mode" };
  if (s.payment_status !== "paid") return { ok: false, reason: "not_paid" };
  if (!inv || inv.id !== s.metadata!.invoice_id) return { ok: false, reason: "unknown_invoice" };
  if (s.metadata!.client_user_id && s.metadata!.client_user_id !== inv.clientUserId) return { ok: false, reason: "wrong_client" };
  if (inv.kind === "estimate") return { ok: false, reason: "estimate" };
  if (inv.status === "paid") return { ok: true, action: "already_paid" };
  if (String(s.currency ?? "").toLowerCase() !== "usd" || !Number.isInteger(s.amount_total) || s.amount_total !== balanceCents(inv)) {
    return { ok: false, reason: "amount_mismatch" };
  }
  if (inv.status !== "sent" && inv.status !== "overdue") return { ok: false, reason: "not_open" };
  return { ok: true, action: "mark_paid" };
}

// ---------------------------------------------------------------- a vet's bill

export type BillPick = { recordId: string; animalId: string; description: string; cents: number };

/** invoice_lines rows for the visits a vet bills: one line each, tied to its care record (source_kind "care"). */
export const careLineRows = (invoiceId: string, picks: BillPick[]) =>
  picks.map((p) => ({ invoice_id: invoiceId, animal_id: p.animalId, description: p.description.slice(0, 200), qty: 1, unit_cents: p.cents, source_kind: "care", care_record_id: p.recordId }));
