import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { isUuid } from "@core/forms/read";
import { MoreBox } from "@core/ui/more-box";
import { PrintButton } from "@/components/riding/print-button";
import { ActButton, dollars, inBook, PrintArea } from "@features/money";
import { longDate, todayIn } from "@/lib/care-dates";
import { loanDropAction } from "../actions/loan-drop-action";
import { loanUnpayAction } from "../actions/loan-unpay-action";
import { SHOWN } from "../config/limits";
import { bookOf } from "../data/book";
import { loanChoices } from "../data/loan-choices";
import { loansOf } from "../data/loans";
import { ahead, bigLast, EVERY, lastPaid, nextOf, totalOf, type Loan } from "../domain/loan";
import { amount, Fact, Own } from "./facts";
import { Failed, FundFrame, FundGate } from "./frame";
import { LoanSheet, PayForm } from "./loan-forms";
import { PaymentTable } from "./payment-table";

/** The next payment with its day and split, and the way to mark it made or take the last one back. */
function Next({ l, today }: { l: Loan; today: string }) {
  const next = nextOf(l), last = lastPaid(l);
  return (
    <section aria-labelledby="n-next" className="no-print grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2 id="n-next" className="text-[19px]">{next ? "Next payment" : "Paid off"}</h2>
      {next && (
        <>
          <p className={next.dueOn < today ? "font-semibold text-error" : "font-semibold"}>{next.dueOn < today && <span>Past: </span>}<span className="num">{longDate(next.dueOn)}</span>, <span className="num">{dollars(totalOf(next))}</span></p>
          <p><span className="num">{dollars(next.interestCents)}</span> <span>of it is interest. That part goes in Money as a cost when you mark it paid.</span></p>
          <PayForm key={next.id} payment={next} today={today} />
          <p className="text-muted">This only writes it down. HorseGPT doesn&apos;t pay the lender for you.</p>
        </>
      )}
      {last?.paidOn && <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><p><span>Last one marked paid</span> <span className="num">{longDate(last.paidOn)}</span></p><ActButton key={last.id} action={loanUnpayAction} fields={{ id: last.id }} label="Take it back" sure="Tap again to take it back" about={l.name} variant="ghost" /></div>}
    </section>
  );
}
function Schedule({ l }: { l: Loan }) {
  const left = l.payments.filter((p) => !p.paidOn), paid = l.payments.filter((p) => p.paidOn), soon = left.slice(0, SHOWN.payments), rest = left.slice(SHOWN.payments), big = bigLast(l);
  return (
    <PrintArea>
      <section aria-labelledby="n-plan" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="n-plan" className="text-[19px]">Payments</h2><span className="no-print"><PrintButton /></span></div>
        {big && <p className="font-semibold"><span>The last payment is bigger:</span> <span className="num">{dollars(totalOf(big))}</span>. <span>Check the payment amount against your loan papers.</span></p>}
        {soon.length > 0 && <PaymentTable title="Payments ahead" rows={soon} />}
        {rest.length > 0 && <MoreBox title="Later payments" count={rest.length}><PaymentTable title="Later payments" rows={rest} /></MoreBox>}
        {paid.length > 0 && <MoreBox title="Payments made" count={paid.length}><PaymentTable title="Payments made" rows={[...paid].reverse()} /></MoreBox>}
        <p className="text-muted">Worked out from what you typed. Your lender counts days its own way, so its figures can differ a little.</p>
      </section>
    </PrintArea>
  );
}

async function One({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const got = isUuid(id) ? await bookOf("fund_loans", id) : null;
  if (!got) notFound();
  const back = { href: inBook("/fund/loans", got.book), label: "All loans" };
  const [{ state, rows: [l] }, { failed, choices }, tz] = await Promise.all([loansOf(got.book, id), loanChoices(got.book), getTz()]);
  if (state !== "ok" || failed) return <FundFrame title="Loan" back={back}><Failed what="This loan didn't load." /></FundFrame>;
  if (!l) notFound();
  const today = todayIn(tz), left = ahead(l), from = choices.applications.find((a) => a.id === l.applicationId), debt = choices.debts.find((d) => d.id === l.assetId);
  return (
    <FundFrame title="Loan" back={back} sub={<Own>{[l.name, l.lender].filter(Boolean).join(", ")}</Own>}>
      <dl className="grid gap-1">
        <Fact label="Still owed">{amount(l.owedCents)}</Fact>
        {left.count > 0 && <><Fact label="How often you pay">{EVERY[l.every]}</Fact><Fact label="Interest for a year"><span className="num">{l.ratePct}%</span></Fact><Fact label="Payments left"><span className="num">{left.count}</span></Fact><Fact label="Interest still to pay">{amount(left.interestCents)}</Fact><Fact label="Last payment">{left.ends && <span className="num">{longDate(left.ends)}</span>}</Fact></>}
        <Fact label="Application">{from && <Link href={`/fund/applications/${from.id}`} className="inline-flex min-h-12 items-center"><Own>{from.name}</Own></Link>}</Fact>
        <Fact label="In What you own and owe">{debt && <Link href={inBook("/money/worth", got.book)} className="inline-flex min-h-12 items-center"><Own>{debt.name}</Own></Link>}</Fact>
        <Fact label="Notes">{l.notes && <Own>{l.notes}</Own>}</Fact>
      </dl>
      <div className="no-print flex flex-wrap items-start gap-2"><LoanSheet key={`${l.owedCents}-${left.count}`} barnId={l.barnId} loan={l} choices={choices} /><ActButton action={loanDropAction} fields={{ id }} label="Remove" sure="Tap again to remove it and its payment days" about={l.name} next={back.href} variant="ghost" /></div>
      <Next l={l} today={today} />
      <Schedule l={l} />
    </FundFrame>
  );
}
export const LoanPage = ({ params }: { params: Promise<{ id: string }> }) => <FundGate>{() => <One params={params} />}</FundGate>;
