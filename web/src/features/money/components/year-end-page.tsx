import "server-only";
import Link from "next/link";
import { PrintButton } from "@/components/riding/print-button";
import { monthTitle, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { YMD } from "../config/money-limits";
import { pickBook } from "../data/books";
import { horseNames } from "../data/horses";
import { bookTotals } from "../data/totals";
import { inBook } from "../domain/book";
import { parseTaxLines } from "../domain/categories";
import { byCategory, byHorse, byMonth, taxTotals } from "../domain/report";
import { ContractorList } from "./contractor-list";
import { MoneyFrame } from "./money-frame";
import { PrintArea } from "./print-area";
import { SumTable } from "./sum-table";
import { TaxLines } from "./tax-lines";

export async function YearEndPage({ searchParams }: { searchParams: Promise<{ book?: string; year?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, tz, note, incomeText, expenseText, crewOn] = await Promise.all([
    pickBook(sp.book), getTz(), liveText("money_tax_note"), liveText("money_income_lines"), liveText("money_expense_lines"), readLiveFlag("money_crew"),
  ]);
  const now = Number(todayIn(tz).slice(0, YMD.year));
  const year = /^20\d\d$/.test(sp.year ?? "") ? (sp.year ?? String(now)) : String(now);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [totals, names] = await Promise.all([bookTotals(book, from, to), horseNames(book)]);
  const horse = (id: string) => (id ? names.get(id) ?? "A horse" : "Not tied to a horse");
  const csv = (layout: string) => inBook(`/money/export?layout=${layout}&from=${from}&to=${to}`, book);
  const years = [Number(year) - 1, Number(year), Number(year) + 1].filter((y) => y <= now);
  return (
    <MoneyFrame title="Taxes" sub="Your year, sorted for your accountant." section="tax" path={`/money/year-end?year=${year}`} book={book} books={books}>
      <PrintArea>
        <p role="note" className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3">{note}</p>
        <div className="no-print flex flex-wrap items-center gap-3">
          <PrintButton />
          <ButtonLink href={csv("schedulef")} prefetch={false} icon="doc">Schedule F file</ButtonLink>
          <ButtonLink href={csv("full")} prefetch={false} icon="doc">Every line file</ButtonLink>
        </div>
        <nav aria-label="Year" className="no-print flex flex-wrap gap-2">
          {years.map((y) => (
            <Link key={y} href={inBook(`/money/year-end?year=${y}`, book)} aria-current={String(y) === year ? "page" : undefined}
              className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${String(y) === year ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{y}</Link>
          ))}
        </nav>
        <h2 className="text-[21px]">{book.name}: {year}</h2>
        {totals.state !== "ok" ? <ErrorState title="The report didn't load." body="Reload the page to try again." />
          : totals.rows.length === 0 ? <p>Nothing is written down for this year.</p> : (
            <>
              <p className="text-muted">The Schedule F lines count only the business share of each amount.</p>
              <TaxLines title="Schedule F income" total="Total business income" lines={taxTotals(totals.rows, "in", parseTaxLines(incomeText))} />
              <TaxLines title="Schedule F expenses" total="Total business expenses" lines={taxTotals(totals.rows, "out", parseTaxLines(expenseText))} />
              <SumTable title="By category" first="Category" rows={byCategory(totals.rows)} />
              <SumTable title="By horse" first="Horse" rows={byHorse(totals.rows).map((r) => ({ ...r, label: horse(r.key) }))} />
              <SumTable title="By month" first="Month" rows={byMonth(totals.rows).map((r) => ({ ...r, label: monthTitle(`${r.key}-01`) }))} />
            </>
          )}
        {crewOn && book.canChange && <ContractorList book={book} year={year} />}
      </PrintArea>
    </MoneyFrame>
  );
}
