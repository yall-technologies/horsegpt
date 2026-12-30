import { longDate } from "@/lib/care-dates";
import { listMyBills, pageNames, type Invoice } from "@/lib/data/invoices";
import { balanceCents, dueWords, isOpen, money, shownStatus, STATUS_WORDS } from "@/lib/invoices";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { stripeReady } from "@features/plans-billing/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { EstimateCard } from "./estimate-card";

const number = (b: Invoice) => <span className="ml-2 text-[15px] font-normal text-muted">{b.number ? `No. ${b.number}` : ""}</span>;
const lines = (b: Invoice) => <ul className="grid gap-1 text-[15px]">{b.lines.map((l) => <li key={l.id} className="flex gap-3"><span className="long-text min-w-0 flex-1">{l.description}</span><span className="num">{money(l.cents)}</span></li>)}</ul>;

/** Invoices and estimates a barn or vet made out to the member. An invoice can be paid by card (Stripe, test mode). */
export async function BillsSent({ today }: { today: string }) {
  const [bills, cardPay] = await Promise.all([listMyBills(), readLiveFlag("money_card_pay")]);
  const names = await pageNames(bills.rows.map((b) => b.barnId));
  const invoices = bills.rows.filter((b) => b.kind === "invoice");
  const open = invoices.filter((b) => isOpen(b.status));
  const paid = invoices.filter((b) => b.status === "paid");
  const estimates = bills.rows.filter((b) => b.kind === "estimate");
  const online = stripeReady() && cardPay;
  const from = (b: Invoice) => names.get(b.barnId) ?? "Your barn";
  return (
    <section aria-labelledby="bl-sent" className="grid gap-6">
      <h2 id="bl-sent">Bills sent to you</h2>
      {bills.state === "missing" ? <NotSwitchedOn what="Bills from your barn or vet" />
        : bills.state === "error" ? <ErrorState title="Your bills didn't load." body="It may be a weak signal. Reload the page to try again." />
          : bills.rows.length === 0 ? <p className="text-muted">No barn or vet has sent you a bill.</p> : (
            <>
              {online && open.length > 0 && (
                <Card tone="cream">
                  <p className="font-semibold">Card payments are only for practice right now.</p>
                  <p className="text-[15px]">No real money moves and your barn or vet isn&apos;t paid. Pay them the way you usually do, and they will mark the bill paid.</p>
                </Card>
              )}
              {estimates.length > 0 && (
                <section aria-labelledby="bl-estimates">
                  <h2 id="bl-estimates" className="mb-2">Estimates</h2>
                  <p className="mb-2 text-muted">An estimate is a price to look over. There is nothing to pay on it.</p>
                  <ul className="grid gap-3">{estimates.map((b) => <EstimateCard key={b.id} estimate={b} from={from(b)}>{lines(b)}</EstimateCard>)}</ul>
                </section>
              )}
              {invoices.length > 0 && (
                <section aria-labelledby="bl-open">
                  <h2 id="bl-open" className="mb-2">Waiting for payment</h2>
                  {open.length === 0 ? <p className="text-muted">You&apos;re all paid up.</p> : (
                    <ul className="grid gap-3">
                      {open.map((b) => {
                        const st = shownStatus(b.status, b.dueOn, today);
                        const owed = balanceCents(b);
                        return (
                          <li key={b.id} data-testid="bill" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                              <h3 className="long-text min-w-0 flex-1 text-[17px]">{from(b)}{number(b)}</h3>
                              <Badge tone={st === "overdue" ? "danger" : "teal"}>{STATUS_WORDS[st]}</Badge>
                              <span className="num text-[22px] font-semibold">{money(owed)}</span>
                            </div>
                            <p className="text-[15px] text-muted">{dueWords({ status: st, dueOn: b.dueOn, paidOn: b.paidOn }, today, longDate)}{b.notes ? ` · ${b.notes}` : ""}</p>
                            {lines(b)}
                            {b.paidCents > 0 && (
                              <dl className="grid gap-1 border-t border-line pt-2 text-[15px]">
                                <div className="flex gap-3"><dt className="min-w-0 flex-1">Invoice total</dt><dd className="num">{money(b.totalCents)}</dd></div>
                                <div className="flex gap-3"><dt className="min-w-0 flex-1">Already paid</dt><dd className="num">{money(b.paidCents)}</dd></div>
                                <div className="flex gap-3 font-semibold"><dt className="min-w-0 flex-1">Still owed</dt><dd className="num">{money(owed)}</dd></div>
                              </dl>
                            )}
                            {owed === 0 ? <p className="text-[15px]">Nothing is left to pay.</p> : online ? (
                              <form method="post" action="/api/billing/invoice-checkout">
                                <input type="hidden" name="invoice" value={b.id} />
                                <Button type="submit" variant="primary" className="w-full md:w-auto" aria-label={`Pay ${money(owed)} to ${from(b)}`}>Pay {money(owed)}</Button>
                              </form>
                            ) : <p className="text-[15px]">Online payment isn&apos;t switched on yet. Pay {from(b)} directly (cash, check or however you usually do), and they will mark it paid.</p>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              )}
              {paid.length > 0 && (
                <section aria-labelledby="bl-paid">
                  <h2 id="bl-paid" className="mb-2">Paid</h2>
                  <ul className="grid gap-2">
                    {paid.map((b) => (
                      <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                        <span className="long-text min-w-0 flex-1 font-semibold">{from(b)}{number(b)}</span>
                        <Badge tone="ok">{dueWords({ status: "paid", dueOn: b.dueOn, paidOn: b.paidOn }, today, longDate)}</Badge>
                        <span className="num font-semibold">{money(b.totalCents)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
    </section>
  );
}
