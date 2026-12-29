import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { TzCookie } from "@/components/care/tz-cookie";
import { PrintButton } from "@/components/riding/print-button";
import { longDate, todayIn } from "@/lib/care-dates";
import { balanceCents, isOpen } from "@/lib/invoices";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { addLateFee } from "../actions/invoice-late-fee";
import { addPayment } from "../actions/invoice-pay";
import { dropPayment } from "../actions/invoice-unpay";
import { remindClient } from "../actions/invoice-remind";
import { removeInvoice } from "../actions/invoice-cancel";
import { sendDraft } from "../actions/invoice-send";
import { INVOICE } from "../config/invoice-limits";
import { WORDS } from "../config/money-limits";
import { pickBook } from "../data/books";
import { horseNames } from "../data/horses";
import { loadInvoice } from "../data/invoice";
import { invoicePeople } from "../data/invoice-people";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { boxAmount } from "../domain/form";
import { markFor } from "../domain/invoice";
import { PAID_HOW, PAID_HOW_KEYS, type PaidHow } from "../domain/line";
import { ActButton } from "./act-button";
import { InvoiceLines } from "./invoice-lines";
import { CopyInvoice, PrivateLink } from "./invoice-tools";
import { MoneyFrame } from "./money-frame";
import { SaveForm } from "./save-form";

const DONE: Record<string, string> = { sent: "Sent.", paid: "Payment written down.", cancelled: "Invoice cancelled. The client no longer owes it." };
const PRINT_CSS = "@media print { nav, header, footer, [role=note] { display: none !important; } }";

/** One invoice or estimate: what is on it, what came in, and what can be done next. */
export async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ book?: string; done?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const found = await loadInvoice(id);
  const i = found.rows[0];
  // A notice can point here without saying whose books: the invoice's own barn books open then.
  const asked = await pickBook(sp.book);
  const mine = i && asked.books.find((b) => b.barnId === i.barnId && b.canChange);
  const book = mine ?? asked.book;
  const path = `/money/invoices/${id}`;
  const frame = { section: "invoices", path: "/money/invoices", book, books: asked.books } as const;
  if (found.state === "error") return <MoneyFrame {...frame} title="Invoice"><ErrorState title="That invoice didn't load." body="It may be a weak signal. Reload the page to try again." /></MoneyFrame>;
  if (!i || !mine) notFound();
  const tz = await getTz();
  const today = todayIn(tz);
  const { sb } = await db();
  const [people, horses, linksOn, links] = await Promise.all([
    invoicePeople(i.barnId), horseNames(book), readLiveFlag("money_invoice_links"), loadRows<{ id: string }>(sb.from("invoice_links").select("id").eq("invoice_id", i.id)),
  ]);
  const estimate = i.kind === "estimate";
  const what = estimate ? "Estimate" : "Invoice";
  const mark = markFor(i, today);
  const left = balanceCents(i);
  const open = !estimate && isOpen(i.status);
  const late = open && i.dueOn !== null && i.dueOn < today;
  const waiting = estimate && isOpen(i.status);
  const client = people.clients.find((c) => c.id === i.clientId);
  const next = (done: string) => inBook(`${path}?done=${done}`, book);
  const cancellable = (open || waiting) && i.payments.length === 0;
  return (
    <MoneyFrame {...frame} title={what}>
      <TzCookie current={tz} />
      <style>{PRINT_CSS}</style>
      <div className="grid max-w-2xl gap-5">
        {sp.done && DONE[sp.done] && <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2 print:hidden">{DONE[sp.done]}</p>}
        <Card>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="long-text min-w-0 flex-1 text-[19px]">{people.nameOf(i)}</h2>
            <Badge tone={mark.tone}>{mark.label}</Badge>
            {open && i.paidCents > 0 && <Badge tone="warn">Part paid</Badge>}
          </div>
          {client && <p className="long-text text-muted">{[client.address, client.email, client.phone].filter(Boolean).join(" · ")}</p>}
          <dl className="my-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
            <dt className="text-muted">From</dt><dd className="long-text">{book.name}</dd>
            {i.number && <><dt className="text-muted">Number</dt><dd>{i.number}</dd></>}
            {i.issuedOn && <><dt className="text-muted">Sent on</dt><dd>{longDate(i.issuedOn)}</dd></>}
            {i.dueOn && !estimate && <><dt className="text-muted">Pay by</dt><dd>{longDate(i.dueOn)}</dd></>}
            {i.paidOn && <><dt className="text-muted">Paid on</dt><dd>{longDate(i.paidOn)}</dd></>}
          </dl>
          <InvoiceLines lines={i.lines.map((l, n) => ({ ...l, id: l.id ?? String(n), horse: l.animalId ? horses.get(l.animalId) : undefined }))} />
          <dl className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t border-line pt-2">
            <dt>Total</dt><dd className="num text-right">{dollars(i.totalCents)}</dd>
            {!estimate && <><dt>Paid so far</dt><dd className="num text-right">{dollars(i.paidCents)}</dd>
              <dt className="text-[20px] font-semibold">Still owed</dt><dd className="num text-right text-[20px] font-semibold" data-testid="balance">{dollars(i.status === "void" ? 0 : left)}</dd></>}
          </dl>
          {i.notes && <p className="long-text mt-3 whitespace-pre-wrap">{i.notes}</p>}
        </Card>

        {i.payments.length > 0 && (
          <section aria-labelledby="inv-paid" className="grid gap-2">
            <h2 id="inv-paid" className="text-[19px]">Payments</h2>
            <ul className="grid gap-2">
              {i.payments.map((p) => (
                <li key={p.id} data-testid="payment" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line px-3 py-2">
                  <span className="long-text min-w-0 flex-1 basis-40">{longDate(p.day)}<span className="block text-[14.5px] text-muted">{PAID_HOW[p.how as PaidHow] ?? "Other"}{p.note ? `, ${p.note}` : ""}</span></span>
                  <span className="num font-semibold">{dollars(p.cents)}</span>
                  {!p.byCard && <span className="print:hidden"><ActButton action={dropPayment} fields={{ payment: p.id }} label="Take back" sure="Tap again to take back" about={`${dollars(p.cents)}, ${longDate(p.day)}`} /></span>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid gap-5 print:hidden">
          {i.status === "draft" && (
            <>
              <SaveForm action={sendDraft} label={estimate ? "Send estimate" : "Send invoice"} name="Send" busy="Sending..." next={next("sent")}>
                <input type="hidden" name="invoice" value={i.id} />
                <Field label="Pay by" htmlFor="inv-due" hint="Leave empty for the usual time to pay."><TextInput id="inv-due" name="due" type="date" defaultValue={i.dueOn ?? ""} min={today} aria-describedby="inv-due-hint" /></Field>
              </SaveForm>
              <div className="flex flex-wrap items-start gap-3">
                <Link href={inBook(`/money/invoices/new?change=${i.id}`, book)} className="btn btn-secondary">Change draft</Link>
                <ActButton action={removeInvoice} fields={{ invoice: i.id }} label="Delete draft" sure="Tap again to delete" about={people.nameOf(i)} next={inBook("/money/invoices?show=drafts", book)} />
              </div>
            </>
          )}
          {open && (
            <Card>
              <h2 className="mb-3 text-[19px]">Money that came in</h2>
              <SaveForm action={addPayment} label="Write down a payment" name="Write down a payment" next={next("paid")}>
                <input type="hidden" name="invoice" value={i.id} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Amount ($)" htmlFor="pay-amount"><TextInput id="pay-amount" name="amount" inputMode="decimal" defaultValue={boxAmount(left)} maxLength={WORDS.amount} autoComplete="off" /></Field>
                  <Field label="Day it came in" htmlFor="pay-day"><TextInput id="pay-day" name="day" type="date" defaultValue={today} max={today} /></Field>
                  <Field label="How" htmlFor="pay-how"><Select id="pay-how" name="how" defaultValue="check">{PAID_HOW_KEYS.map((k) => <option key={k} value={k}>{PAID_HOW[k]}</option>)}</Select></Field>
                  <Field label="Note" htmlFor="pay-note" hint="No bank or card numbers."><TextInput id="pay-note" name="note" maxLength={INVOICE.payNote} autoComplete="off" aria-describedby="pay-note-hint" /></Field>
                </div>
              </SaveForm>
            </Card>
          )}
          <div className="flex flex-wrap items-start gap-3">
            {open && i.clientUserId && <ActButton action={remindClient} fields={{ invoice: i.id }} label="Remind" about={people.nameOf(i)} />}
            {late && (
              <Sheet label="Add a late fee" title="Add a late fee" variant="secondary">
                <SaveForm action={addLateFee} label="Add late fee" name="Late fee">
                  <input type="hidden" name="invoice" value={i.id} />
                  <Field label="Late fee ($)" htmlFor="late-amount"><TextInput id="late-amount" name="amount" inputMode="decimal" maxLength={WORDS.amount} autoComplete="off" /></Field>
                </SaveForm>
              </Sheet>
            )}
            {i.status !== "draft" && <CopyInvoice invoice={i.id} bookKey={book.key} label={estimate ? "Make invoice from estimate" : "Copy"} />}
            {cancellable && <ActButton action={removeInvoice} fields={{ invoice: i.id }} label={estimate ? "Cancel estimate" : "Cancel invoice"} sure="Tap again to cancel" about={people.nameOf(i)} next={next("cancelled")} />}
            <PrintButton />
          </div>
          {open && !i.clientUserId && <p className="text-muted">This client has no account here. Print the invoice for them.</p>}
          {linksOn && i.status !== "draft" && i.status !== "void" && <PrivateLink invoice={i.id} hasOne={links.rows.length > 0} />}
          <p><Link href={inBook("/money/invoices", book)} className="inline-flex min-h-12 items-center font-semibold">Back to invoices</Link></p>
        </div>
      </div>
    </MoneyFrame>
  );
}
