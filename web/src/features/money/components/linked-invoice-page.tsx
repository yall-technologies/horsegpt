import "server-only";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/riding/print-button";
import { longDate } from "@/lib/care-dates";
import { PublicPage } from "@features/app-shell";
import { Logo } from "@core/ui/logo";
import { dollars } from "../domain/dollars";
import { openInvoiceLink } from "../services/open-invoice-link";
import { InvoiceLines } from "./invoice-lines";

/** What a private invoice link opens, for someone without an account. */
export async function LinkedInvoicePage({ params }: { params: Promise<{ code: string }> }) {
  const i = await openInvoiceLink((await params).code);
  if (i === "down") return <PublicPage className="mx-auto grid max-w-[640px] gap-4 px-5 py-8"><h1>This didn&apos;t load</h1><p role="alert">Check your signal and open the link again.</p></PublicPage>;
  if (!i) notFound();
  const estimate = i.kind === "estimate";
  const state = i.status === "void" ? "Cancelled" : estimate ? "Estimate, nothing is owed" : i.status === "paid" ? "Paid" : "Waiting to be paid";
  const total = i.lines.reduce((n, l) => n + l.amount_cents, 0);
  const paid = estimate || i.status === "void" ? 0 : Math.max(0, total - i.balance_cents);
  return (
    <PublicPage className="mx-auto grid max-w-[640px] gap-5 px-5 py-8">
      <Logo />
      <h1 className="long-text">{estimate ? "Estimate" : "Invoice"}</h1>
      <p className="font-semibold">{state}</p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt className="text-muted">From</dt><dd className="long-text">{i.barn}</dd>
        <dt className="text-muted">To</dt><dd className="long-text">{i.client}</dd>
        {i.number && <><dt className="text-muted">Number</dt><dd>{i.number}</dd></>}
        {i.issued_on && <><dt className="text-muted">Sent on</dt><dd>{longDate(i.issued_on)}</dd></>}
        {i.due_on && !estimate && <><dt className="text-muted">Pay by</dt><dd>{longDate(i.due_on)}</dd></>}
        {i.paid_on && <><dt className="text-muted">Paid on</dt><dd>{longDate(i.paid_on)}</dd></>}
      </dl>
      <InvoiceLines lines={i.lines.map((l, n) => ({ id: String(n), description: l.description, qty: Number(l.qty), unitCents: l.unit_cents, cents: l.amount_cents }))} />
      {paid > 0 && (
        <dl className="grid gap-1 border-t border-line pt-3">
          <div className="flex justify-between gap-3"><dt>Total</dt><dd className="num">{dollars(total)}</dd></div>
          <div className="flex justify-between gap-3"><dt>Paid so far</dt><dd className="num">{dollars(paid)}</dd></div>
        </dl>
      )}
      <p className="flex justify-between gap-3 border-t border-line pt-3 text-[20px] font-semibold">
        <span>{estimate ? "Total" : "Still owed"}</span>
        <span className="num">{dollars(estimate ? total : i.status === "void" ? 0 : Math.max(0, i.balance_cents))}</span>
      </p>
      {i.notes && <p className="long-text whitespace-pre-wrap">{i.notes}</p>}
      <div className="print:hidden"><PrintButton /></div>
    </PublicPage>
  );
}
