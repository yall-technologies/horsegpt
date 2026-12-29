import "server-only";
import Link from "next/link";
import { Field, TextInput } from "@/components/care/fields";
import { PrintButton } from "@/components/riding/print-button";
import { longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { listExpenses } from "@/lib/data/money";
import { incomeByHorse } from "@/lib/data/money-extra";
import { totals as expenseTotals } from "@/lib/expense-csv";
import { compareMonths, horseByMonth, horseProfit, roiPercent } from "@/lib/money-plus";
import { getTz } from "@core/config/tz";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { YMD } from "../config/money-limits";
import { pickBook } from "../data/books";
import { horseNames } from "../data/horses";
import { bookTotals } from "../data/totals";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { RANGES, rangeOf } from "../domain/range";
import { byCategory, byHorse, byMonth, sumOf } from "../domain/report";
import { MoneyFrame } from "./money-frame";
import { PrintArea } from "./print-area";
import { SumBars } from "./sum-bars";
import { TotalCards } from "./total-cards";

type Params = { book?: string; range?: string; from?: string; to?: string };

export async function ReportsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const [{ book, books }, tz] = await Promise.all([pickBook(sp.book), getTz()]);
  const range = rangeOf(sp, todayIn(tz));
  const mine = book.canChange && !book.barnId;
  const [totals, names, winnings, expenses] = await Promise.all([bookTotals(book, range.from, range.to), horseNames(book), mine ? incomeByHorse(range.from, range.to) : null, mine ? listExpenses(range.from, range.to) : null]);
  const horse = (id: string) => (id ? names.get(id) ?? "A horse" : "Not tied to a horse");
  const won = [...(winnings?.map ?? [])].filter(([, v]) => v.winnings != null && v.winnings > 0);
  const months = compareMonths(expenses?.rows ?? [], range.to.slice(0, YMD.month));
  const byHorseMonth = horseByMonth(expenses?.rows ?? [], [months.ym]);
  const spent = expenseTotals(expenses?.rows ?? []);
  const path = `/money/reports?range=${range.key}${range.key === "own" ? `&from=${range.from}&to=${range.to}` : ""}`;
  return (
    <MoneyFrame title="Reports" section="reports" path={path} book={book} books={books} action={<span className="no-print"><PrintButton /></span>}>
      <PrintArea>
        <nav aria-label="Dates" className="no-print flex flex-wrap gap-2">
          {RANGES.filter(([k]) => k !== "own").map(([k, label]) => (
            <Link key={k} href={inBook(`/money/reports?range=${k}`, book)} aria-current={k === range.key ? "page" : undefined}
              className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${k === range.key ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{label}</Link>
          ))}
        </nav>
        <form method="get" action="/money/reports" aria-label="Own dates" className="no-print flex flex-wrap items-end gap-3">
          <input type="hidden" name="range" value="own" />
          {book.key !== "me" && <input type="hidden" name="book" value={book.key} />}
          <Field label="From" htmlFor="r-from"><TextInput id="r-from" name="from" type="date" defaultValue={range.from} required /></Field>
          <Field label="To" htmlFor="r-to"><TextInput id="r-to" name="to" type="date" defaultValue={range.to} required /></Field>
          <Button type="submit">Show these dates</Button>
        </form>
        <p className="text-muted">{book.name}: {longDate(range.from)} to {longDate(range.to)}</p>
        {totals.state !== "ok" ? <ErrorState title="The report didn't load." body="Reload the page to try again." />
          : totals.rows.length === 0 ? <EmptyState icon="database" title="Nothing in these dates" body="Pick other dates, or write down money in and out first." />
          : (
            <>
              <TotalCards moneyIn={sumOf(totals.rows, "in")} moneyOut={sumOf(totals.rows, "out")} />
              <div className="grid items-start gap-4 lg:grid-cols-3">
                <SumBars title="By month" rows={byMonth(totals.rows).map((r) => ({ ...r, label: monthTitle(`${r.key}-01`) }))} />
                <SumBars title="By category" rows={byCategory(totals.rows)} />
                <SumBars title="By horse" rows={byHorse(totals.rows).map((r) => ({ ...r, label: horse(r.key) }))} />
              </div>
            </>
          )}
        {winnings?.failed && <p role="status">Winnings from results didn&apos;t load.</p>}
        {won.length > 0 && (
          <section aria-labelledby="r-won">
            <h2 id="r-won" className="mb-1 text-[19px]">Winnings from results you hold</h2>
            <p className="mb-2 text-muted">These are not added to money in, so prize money isn&apos;t counted twice.</p>
            <ul className="grid gap-1">{won.map(([id, v]) => {
              const spent = byHorseMonth.get(id)?.get(months.ym) ?? 0;
              const profit = horseProfit(spent, v);
              const roi = roiPercent(profit.net, spent);
              return <li key={id} className="flex flex-wrap justify-between gap-x-3 border-b border-line py-1.5"><span className="long-text">{horse(id)}</span><span className="num">{dollars(v.winnings ?? 0)}{roi == null ? "" : ` · ${roi}%`}</span></li>;
            })}</ul>
            <p className="mt-1 font-semibold">Total winnings: <span className="num">{dollars(won.reduce((n, [, v]) => n + (v.winnings ?? 0), 0))}</span></p>
            <p className="text-muted">This month {dollars(months.thisMonth.all)}, last month {dollars(months.lastMonth.all)}. Costs on file: {dollars(spent.all)}.</p>
          </section>
        )}
      </PrintArea>
    </MoneyFrame>
  );
}
