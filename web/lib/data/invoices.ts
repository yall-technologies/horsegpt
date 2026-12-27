import "server-only";
import { type Line, invoiceTotal, careLineRows, type BillPick } from "@/lib/invoices";
import { db, savedError, type Saved } from "@core/data/db";
import { friendly } from "./barn-team";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

// Invoices for barns and vets. Backend: 20261216130000_horsegpt_barn_care.sql (schema horsegpt). No new tables.
//   client_invoices (barn_id = the barn or practice page that bills, client_user_id, number, status draft|sent|paid|overdue|void,
//     issued_on, due_on, paid_on, period_start/end, notes). Rows are written by people with money access at that page;
//     the client sees their own once they are not a draft. A trigger refuses a client who is not on that page's team.
//   invoice_lines (invoice_id, animal_id, description, qty, unit_cents, amount_cents (generated), source_kind board|expense|care|lesson|other,
//     expense_id (unique: an expense is billed once), care_record_id).
//   board_plans (barn_id, animal_id, client_user_id, description, monthly_cents, starts_on, ends_on).
//   rpc board_billing_run(p_barn, p_month, p_due_days) makes one DRAFT invoice per client from board plans and billable expenses;
//   rpc invoice_send(p_invoice, p_due_on) -> status 'sent' (+ a due-date calendar item); rpc invoice_mark_paid(p_invoice, p_paid_on).
// Online payment (Stripe Checkout, test mode) is in app/api/billing/invoice-checkout; the webhook marks invoices paid (lib/billing/barn-invoice.ts).

const SIGN_IN = { ok: false as const, error: "Sign in again to do that." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);

export type Invoice = {
  id: string; barnId: string; clientUserId: string; number: string | null; status: string; issuedOn: string | null; dueOn: string | null;
  paidOn: string | null; periodStart: string | null; periodEnd: string | null; notes: string | null; createdAt: string; lines: Line[]; totalCents: number;
};
type LineRow = { id: string; description: string; qty: number | string; unit_cents: number | string; amount_cents: number | string; animal_id: string | null; source_kind: string; care_record_id: string | null };
type InvRow = {
  id: string; barn_id: string; client_user_id: string; number: string | null; status: string; issued_on: string | null; due_on: string | null; paid_on: string | null;
  period_start: string | null; period_end: string | null; notes: string | null; created_at: string; invoice_lines: LineRow[] | null;
};
const COLS = "id,barn_id,client_user_id,number,status,issued_on,due_on,paid_on,period_start,period_end,notes,created_at,invoice_lines(id,description,qty,unit_cents,amount_cents,animal_id,source_kind,care_record_id)";
const toLine = (l: LineRow): Line => ({ id: l.id, description: l.description, qty: Number(l.qty), unitCents: Number(l.unit_cents), cents: Number(l.amount_cents), animalId: l.animal_id, sourceKind: l.source_kind, careRecordId: l.care_record_id });
export const toInvoice = (r: InvRow): Invoice => {
  const lines = (r.invoice_lines ?? []).map(toLine);
  return { id: r.id, barnId: r.barn_id, clientUserId: r.client_user_id, number: r.number, status: r.status, issuedOn: r.issued_on, dueOn: r.due_on, paidOn: r.paid_on,
    periodStart: r.period_start, periodEnd: r.period_end, notes: r.notes, createdAt: r.created_at, lines, totalCents: invoiceTotal(lines) };
};

/** Everything a barn (or vet practice) has billed, newest first. Needs money access at that page. */
export async function listBarnInvoices(barn: string): Promise<Loaded<Invoice>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<InvRow>(sb.from("client_invoices").select(COLS).eq("barn_id", barn).order("created_at", { ascending: false }).limit(300));
  return { rows: r.rows.map(toInvoice), state: r.state };
}

/** Invoices made out to me that I can see (sent, overdue, paid): the Bills screen. */
export async function listMyBills(): Promise<Loaded<Invoice>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<InvRow>(sb.from("client_invoices").select(COLS).eq("client_user_id", userId).in("status", ["sent", "overdue", "paid"])
    .order("created_at", { ascending: false }).limit(200));
  return { rows: r.rows.map(toInvoice), state: r.state };
}

export async function getMyBill(id: string): Promise<Invoice | null> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(id)) return null;
  const { data, error } = await sb.from("client_invoices").select(COLS).eq("id", id).eq("client_user_id", userId).limit(1);
  if (error || !data?.length) return null;
  return toInvoice(data[0] as unknown as InvRow);
}

/** Which of these barns and practices can be paid by card. A failed read means no card. */
export async function pagesTakingCards(ids: string[]): Promise<Set<string>> {
  const { sb, userId } = await db();
  const want = userId ? [...new Set(ids)].filter(isUuid) : [];
  const answers = await Promise.all(want.map((id) => sb.rpc("bill_takes_cards", { p_page: id })));
  return new Set(want.filter((_, i) => answers[i]!.data === true));
}

const NOBODY = "00000000-0000-0000-0000-000000000000";
/** Do card payments on bills go to HorseGPT's own test account? Yes until seller sign-up is on: then a page that isn't there takes no cards. A failed read says no. */
export async function billsPayHorseGpt(): Promise<boolean> {
  return (await (await db()).sb.rpc("bill_takes_cards", { p_page: NOBODY })).data === true;
}

/** Names of the barns and practices that sent bills (profiles are public to members; a hidden page reads as "Your barn"). */
export async function pageNames(ids: string[]): Promise<Map<string, string>> {
  const { sb, userId } = await db();
  const out = new Map<string, string>();
  const want = [...new Set(ids)].filter(isUuid);
  if (!userId || !want.length) return out;
  const { data } = await sb.from("profiles").select("id,name").in("id", want).limit(200);
  for (const p of (data ?? []) as { id: string; name: string }[]) out.set(p.id, p.name);
  return out;
}

// ---------------------------------------------------------------- the barn owner's side

export type BoardPlan = { id: string; animalId: string; clientUserId: string; description: string; monthlyCents: number; startsOn: string; endsOn: string | null };
export async function listBoardPlans(barn: string): Promise<Loaded<BoardPlan>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; animal_id: string; client_user_id: string; description: string; monthly_cents: number | string; starts_on: string; ends_on: string | null }>(
    sb.from("board_plans").select("id,animal_id,client_user_id,description,monthly_cents,starts_on,ends_on").eq("barn_id", barn).order("starts_on", { ascending: false }).limit(500));
  return { rows: r.rows.map((p) => ({ id: p.id, animalId: p.animal_id, clientUserId: p.client_user_id, description: p.description, monthlyCents: Number(p.monthly_cents), startsOn: p.starts_on, endsOn: p.ends_on })), state: r.state };
}

export async function addBoardPlan(p: { barn: string; animalId: string; clientUserId: string; description: string; monthlyCents: number; startsOn: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("board_plans").insert({
    barn_id: p.barn, animal_id: p.animalId, client_user_id: p.clientUserId, description: p.description, monthly_cents: p.monthlyCents, starts_on: p.startsOn,
  }).select("id").single();
  if (error || !data) return /HG_NOT_ON_TEAM/.test(error?.message ?? "") ? { ok: false, error: "Invite that person to your barn as a client first." } : savedError(error, "addBoardPlan");
  return { ok: true, id: (data as { id: string }).id };
}

export async function endBoardPlan(id: string, on: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("board_plans").update({ ends_on: on }).eq("id", id);
  return error ? savedError(error, "endBoardPlan") : { ok: true, id };
}

export type Unbilled = { id: string; date: string; kind: string; cents: number; vendor: string | null; animalId: string | null };
/** Barn expenses marked "bill the client" that no invoice line has taken yet. */
export async function listUnbilledExpenses(barn: string): Promise<Loaded<Unbilled>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const e = await loadRows<{ id: string; spent_on: string; kind: string; amount_cents: number | string; vendor: string | null; animal_id: string | null }>(
    sb.from("expenses").select("id,spent_on,kind,amount_cents,vendor,animal_id").eq("barn_id", barn).eq("billable_to_client", true).order("spent_on", { ascending: false }).limit(500));
  if (e.state !== "ok" || !e.rows.length) return { rows: [], state: e.state };
  const l = await loadRows<{ expense_id: string | null }>(sb.from("invoice_lines").select("expense_id").in("expense_id", e.rows.map((x) => x.id)).limit(1000));
  const billed = new Set(l.rows.map((x) => x.expense_id));
  return { rows: e.rows.filter((x) => !billed.has(x.id)).map((x) => ({ id: x.id, date: x.spent_on, kind: x.kind, cents: Number(x.amount_cents), vendor: x.vendor, animalId: x.animal_id })), state: l.state === "error" ? "error" : "ok" };
}

/** Make this month's draft invoices from board plans and billable expenses. Returns how many invoices were made or topped up. */
export async function runBoardBilling(barn: string, month: string, dueDays: number): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("board_billing_run", { p_barn: barn, p_month: month, p_due_days: dueDays });
  if (error) return { ok: false, error: isMissing(error) ? "Billing isn't switched on yet." : friendly(error.message, "That didn't work. Check your signal and try again.") };
  return { ok: true, id: Number(data ?? 0) };
}

export async function sendInvoice(id: string, dueOn: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("invoice_send", { p_invoice: id, p_due_on: dueOn });
  return error ? { ok: false, error: friendly(error.message, "That didn't send. Check your signal and try again.") } : { ok: true, id };
}

export async function markInvoicePaid(id: string, paidOn: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("invoice_mark_paid", { p_invoice: id, p_paid_on: paidOn });
  return error ? { ok: false, error: friendly(error.message, "That didn't save. Check your signal and try again.") } : { ok: true, id };
}

/** Cancel a sent invoice, or delete a draft. */
export async function cancelInvoice(id: string, draft: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = draft ? await sb.from("client_invoices").delete().eq("id", id) : await sb.from("client_invoices").update({ status: "void" }).eq("id", id);
  return error ? savedError(error, "cancelInvoice") : { ok: true, id };
}

// ---------------------------------------------------------------- a vet's bill

/** Which care records already sit on a live (not cancelled) invoice: record id -> invoice number and total. */
export async function billedRecords(recordIds: string[]): Promise<Map<string, { invoiceId: string; number: string | null; status: string; cents: number }>> {
  const { sb, userId } = await db();
  const out = new Map<string, { invoiceId: string; number: string | null; status: string; cents: number }>();
  if (!userId || !recordIds.length) return out;
  const l = await loadRows<{ care_record_id: string; invoice_id: string; amount_cents: number | string }>(
    sb.from("invoice_lines").select("care_record_id,invoice_id,amount_cents").in("care_record_id", recordIds).limit(2000));
  if (!l.rows.length) return out;
  const inv = await loadRows<{ id: string; number: string | null; status: string }>(sb.from("client_invoices").select("id,number,status").in("id", [...new Set(l.rows.map((x) => x.invoice_id))]).limit(2000));
  const by = new Map(inv.rows.map((i) => [i.id, i]));
  for (const x of l.rows) {
    const i = by.get(x.invoice_id);
    if (i && i.status !== "void") out.set(x.care_record_id, { invoiceId: i.id, number: i.number, status: i.status, cents: Number(x.amount_cents) });
  }
  return out;
}

/** Make an invoice from visits (one line per visit, tied to its care record) and send it. The invoice page is the vet's own practice page. */
export async function createCareInvoice(i: { barn: string; clientUserId: string; picks: BillPick[]; dueOn: string; notes: string | null; today: string }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const head = await sb.from("client_invoices").insert({
    barn_id: i.barn, client_user_id: i.clientUserId, period_start: i.today, period_end: i.today, due_on: i.dueOn, notes: i.notes,
  }).select("id").single();
  if (head.error || !head.data) {
    if (/HG_NOT_ON_TEAM/.test(head.error?.message ?? "")) return { ok: false, error: "The owner has to join your practice as a client first. Send them an invite below." };
    return savedError(head.error, "createCareInvoice");
  }
  const id = (head.data as { id: string }).id;
  const lines = await sb.from("invoice_lines").insert(careLineRows(id, i.picks));
  if (lines.error) {
    await sb.from("client_invoices").delete().eq("id", id); // never leave an empty bill
    return savedError(lines.error, "createCareInvoice lines");
  }
  const sent = await sendInvoice(id, i.dueOn);
  if (!sent.ok) return { ok: false, error: `The bill was saved as a draft but not sent: ${sent.error}` };
  return { ok: true, id };
}

/** Horses at this barn (for a board plan), by call name. */
export async function barnHorses(barn: string): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ animal_id: string; name: string; barn_name: string | null }>(sb.rpc("my_care_horses", { p_barn: barn }));
  return r.rows.map((h) => ({ id: h.animal_id, name: h.barn_name?.trim() || h.name })).sort((a, b) => a.name.localeCompare(b.name));
}
