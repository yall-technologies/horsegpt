import { addDays, longDate } from "@/lib/care-dates";
import { listBarnInvoices } from "@/lib/data/invoices";
import { balanceCents, isOpen } from "@/lib/invoices";
import { liveNumbers } from "@core/policy/live";
import { Card } from "@core/ui/card";
import type { Bill } from "../data/bills";
import type { Book } from "../domain/book";
import { dollars } from "../domain/dollars";
import { billsDueBy } from "../domain/money-plan";

/** A short look ahead: bills coming due, and for a barn the invoices still owed to it. It says what is counted. */
export async function CashForecast({ book, bills, today }: { book: Book; bills: Bill[]; today: string }) {
  const { money_forecast_days: days } = await liveNumbers(["money_forecast_days"]);
  const last = addDays(today, days);
  const out = billsDueBy(bills, last);
  // Only a person with money access can read the barn's invoices, so someone who may only look is not shown a false zero.
  const invoices = book.barnId && book.canChange ? await listBarnInvoices(book.barnId) : null;
  const owed = invoices?.state === "ok" ? invoices.rows.filter((i) => i.kind === "invoice" && isOpen(i.status)).reduce((n, i) => n + balanceCents(i), 0) : null;
  return (
    <Card className="grid gap-2" data-testid="forecast">
      <h3 className="text-[18px] font-semibold">Cash ahead</h3>
      <p className="flex flex-wrap gap-x-2 text-muted"><span>From today to</span><span>{longDate(last)}</span></p>
      <dl className="grid gap-1">
        <div className="flex gap-3"><dt className="min-w-0 flex-1">Bills to pay</dt><dd className="num font-semibold" data-testid="forecast-out">{dollars(out.cents)}</dd></div>
        {owed !== null && <div className="flex gap-3"><dt className="min-w-0 flex-1">Invoices still owed to the barn</dt><dd className="num font-semibold" data-testid="forecast-in">{dollars(owed)}</dd></div>}
        {owed !== null && <div className="flex gap-3 border-t border-line pt-1"><dt className="min-w-0 flex-1">{owed >= out.cents ? "Owed to the barn beyond the bills" : "Short of covering the bills"}</dt><dd className="num font-semibold">{dollars(Math.abs(owed - out.cents))}</dd></div>}
      </dl>
      {invoices?.state === "error" && <p role="alert">The invoices didn&apos;t load, so only the bills are shown.</p>}
      <p className="text-[14.5px] text-muted">Counted: the bills listed here, late ones and repeats included.</p>
      {owed !== null && <p className="text-[14.5px] text-muted">Also counted: what is still owed on invoices already sent, whatever day they are due.</p>}
      <p className="text-[14.5px] text-muted">Not counted: money in the bank, and costs or income that aren&apos;t listed.</p>
    </Card>
  );
}
