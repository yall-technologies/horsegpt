import type { Metadata } from "next";
import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { stripeReady } from "@features/plans-billing/server";
import { billsPayHorseGpt, listMyBills, pageNames, pagesTakingCards, type Invoice } from "@/lib/data/invoices";
import { dueWords, isOpen, money, shownStatus, STATUS_WORDS } from "@/lib/invoices";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Bills" };

const PROBLEM: Record<string, string> = {
  gone: "That bill isn't on your account.", not_open: "That bill isn't waiting for payment.", off: "Online payment isn't switched on yet. Pay the sender directly.",
  empty: "That bill has nothing to pay.", failed: "Checkout didn't start. Try again in a minute.",
  no_cards: "They can't be paid by card right now. Pay them directly.",
};

// Bills made out to me by a barn or a vet. Pay by card (Stripe Checkout, TEST mode) once the sender has sent them.
export default async function BillsPage({ searchParams }: { searchParams: Promise<{ paid?: string; canceled?: string; problem?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const bills = await listMyBills();
  const open = bills.rows.filter((b) => isOpen(b.status));
  const [names, cards, toUs] = await Promise.all([pageNames(bills.rows.map((b) => b.barnId)), pagesTakingCards(open.map((b) => b.barnId)), billsPayHorseGpt()]);
  const paid = bills.rows.filter((b) => b.status === "paid");
  const online = stripeReady();
  const from = (b: Invoice) => names.get(b.barnId) ?? "Your barn";
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Bills" sub="What your barn or vet has billed you. Pay by card, or pay them directly." action={<Link href="/money" className="inline-flex min-h-12 items-center font-semibold">Back to Money</Link>} />
      {sp.paid && <p role="status" className="mb-4 flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2"><Icon name="check" className="mt-0.5 text-ok" />Thank you. Your payment went through. The bill shows as paid in a moment; reload if it still says waiting.</p>}
      {sp.canceled && <p role="status" className="mb-4 rounded-[12px] border border-line bg-soft px-3 py-2">Payment cancelled. Nothing was charged.</p>}
      {sp.problem && <p role="alert" className="mb-4 flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2"><Icon name="alert" className="mt-0.5 text-error" />{PROBLEM[sp.problem] ?? "That didn't work."}</p>}
      <Card tone="cream" className="mb-6">
        <p className="font-semibold">Card payments are in test mode.</p>
        <p className="text-[15px]">{toUs ? <>Use the Stripe test card 4242 4242 4242 4242. No real money moves, and the payment goes to HorseGPT&apos;s own Stripe test account, not to your barn&apos;s bank. Sending it to your barn&apos;s own bank isn&apos;t open yet.</> : <>Use the Stripe test card 4242 4242 4242 4242. No real money moves.</>}</p>
      </Card>
      {bills.state === "missing" ? <NotSwitchedOn what="Bills" /> : bills.state === "error" ? <ErrorState title="Your bills didn't load." body="It may be a weak signal. Reload the page to try again." /> : bills.rows.length === 0 ? (
        <EmptyState icon="doc" title="No bills" body="When a barn or vet sends you a bill, it shows up here, and you can pay it by card." />
      ) : (
        <div className="grid gap-8">
          <section aria-labelledby="bl-open">
            <h2 id="bl-open" className="mb-2">Waiting for payment</h2>
            {open.length === 0 ? <p className="text-muted">You&apos;re all paid up.</p> : (
              <ul className="grid gap-3">
                {open.map((b) => {
                  const st = shownStatus(b.status, b.dueOn, today);
                  return (
                    <li key={b.id} data-testid="bill" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="long-text min-w-0 flex-1 text-[17px]">{from(b)}<span className="ml-2 text-[15px] font-normal text-muted">{b.number ? `No. ${b.number}` : ""}</span></h3>
                        <Badge tone={st === "overdue" ? "danger" : "teal"}>{STATUS_WORDS[st]}</Badge>
                        <span className="num text-[22px] font-semibold">{money(b.totalCents)}</span>
                      </div>
                      <p className="text-[15px] text-muted">{dueWords({ status: st, dueOn: b.dueOn, paidOn: b.paidOn }, today, longDate)}{b.notes ? ` · ${b.notes}` : ""}</p>
                      <ul className="grid gap-1 text-[15px]">{b.lines.map((l) => <li key={l.id} className="flex gap-3"><span className="long-text min-w-0 flex-1">{l.description}</span><span className="num">{money(l.cents)}</span></li>)}</ul>
                      {!cards.has(b.barnId) ? <p className="text-[15px] text-muted">They can&apos;t be paid by card right now. Pay them directly.</p> : online ? (
                        <form method="post" action="/api/billing/invoice-checkout">
                          <input type="hidden" name="invoice" value={b.id} />
                          <Button type="submit" variant="primary" className="w-full md:w-auto" aria-label={`Pay ${money(b.totalCents)} to ${from(b)}`}>Pay {money(b.totalCents)}</Button>
                        </form>
                      ) : <p className="text-[15px]">Online payment isn&apos;t switched on yet. Pay {from(b)} directly (cash, check or however you usually do), and they will mark it paid.</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          {paid.length > 0 && (
            <section aria-labelledby="bl-paid">
              <h2 id="bl-paid" className="mb-2">Paid</h2>
              <ul className="grid gap-2">
                {paid.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="long-text min-w-0 flex-1 font-semibold">{from(b)}<span className="ml-2 text-[14.5px] font-normal text-muted">{b.number ? `No. ${b.number}` : ""}</span></span>
                    <Badge tone="ok">{dueWords({ status: "paid", dueOn: b.dueOn, paidOn: b.paidOn }, today, longDate)}</Badge>
                    <span className="num font-semibold">{money(b.totalCents)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
