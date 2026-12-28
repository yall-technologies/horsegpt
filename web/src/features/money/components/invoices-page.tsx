import "server-only";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { longDate, todayIn } from "@/lib/care-dates";
import { listBarnInvoices } from "@/lib/data/invoices";
import { balanceCents, dueWords, isOpen } from "@/lib/invoices";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Tabs } from "@core/ui/tabs";
import { pickBook } from "../data/books";
import { invoicePeople } from "../data/invoice-people";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { invoicesFor, markFor, owedCents, showFrom, SHOWS, type Show } from "../domain/invoice";
import { MoneyFrame } from "./money-frame";
import { NoBarnBooks } from "./no-barn-books";

const NONE: Record<Show, string> = { open: "Nothing is waiting to be paid.", paid: "No paid invoices yet.", drafts: "No drafts.", estimates: "No estimates waiting." };

/** What is owed to the barn, late first. */
export async function InvoicesPage({ searchParams }: { searchParams: Promise<{ book?: string; show?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const tz = await getTz();
  const today = todayIn(tz);
  const barn = book.canChange ? book.barnId : null;
  const [inv, people] = barn ? await Promise.all([listBarnInvoices(barn), invoicePeople(barn)]) : [null, null];
  const show = showFrom(sp.show);
  const rows = invoicesFor(inv?.rows ?? [], show);
  return (
    <MoneyFrame title="Invoices" sub="What your clients owe the barn." section="invoices" path="/money/invoices" book={book} books={books}
      action={barn ? <ButtonLink href={inBook("/money/invoices/new", book)} variant="primary" icon="plus">New invoice</ButtonLink> : undefined}>
      <TzCookie current={tz} />
      {!inv || !people ? <NoBarnBooks books={books} path="/money/invoices" /> : inv.state === "error" ? (
        <ErrorState title="Invoices didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : (
        <div className="grid gap-4">
          <p className="rounded-[16px] border border-line bg-side p-4"><span className="block text-muted">Owed to you</span><span className="num text-[28px] font-semibold" data-testid="owed">{dollars(owedCents(inv.rows))}</span></p>
          <p className="flex flex-wrap gap-x-5">
            <Link href={inBook("/money/clients", book)} className="inline-flex min-h-12 items-center font-semibold">Clients without an account</Link>
            <Link href="/barn/billing" className="inline-flex min-h-12 items-center font-semibold">Board plans and monthly invoices</Link>
          </p>
          <Tabs label="Which invoices" current={show} items={SHOWS.map((s) => ({ key: s.key, label: s.label, href: inBook(`/money/invoices?show=${s.key}`, book) }))} />
          {rows.length === 0 ? <EmptyState icon="file" title={NONE[show]} /> : (
            <ul className="grid gap-3">
              {rows.map((i) => {
                const mark = markFor(i, today);
                return (
                  <li key={i.id} data-testid="invoice-row">
                    <Link href={inBook(`/money/invoices/${i.id}`, book)} className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-soft hover:text-ink">
                      <span className="long-text min-w-0 flex-1 basis-40"><span className="block font-semibold">{people.nameOf(i)}</span>
                        <span className="block text-[14.5px] text-muted">{i.status === "draft" || i.status === "void" || i.kind === "estimate" ? i.number : `${i.number ?? ""} · ${dueWords(i, today, longDate)}`}</span></span>
                      <Badge tone={mark.tone}>{mark.label}</Badge>
                      {isOpen(i.status) && i.paidCents > 0 && i.kind === "invoice" && <Badge tone="warn">Part paid</Badge>}
                      <span className="num ml-auto text-[20px] font-semibold">{dollars(isOpen(i.status) && i.kind === "invoice" ? balanceCents(i) : i.totalCents)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </MoneyFrame>
  );
}
