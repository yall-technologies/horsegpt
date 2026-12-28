import Link from "next/link";
import { TzCookie } from "@/components/care/tz-cookie";
import { addDays, isYmd, longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { changeWords } from "@/lib/money-plus";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { pickBook } from "../data/books";
import { bookCategories } from "../data/book-categories";
import { foundCosts } from "../data/found-costs";
import { horseNames } from "../data/horses";
import { lineExtras } from "../data/line-files";
import { bookLines } from "../data/lines";
import { billsDue, bookBudgets } from "../data/overview";
import { bookTotals } from "../data/totals";
import { EVERY_DAY, HOME_ROWS } from "../config/books-limits";
import { MONTHS_IN_YEAR, WORDS } from "../config/money-limits";
import { inBook, OWN_BOOK } from "../domain/book";
import { budgetAlerts } from "../domain/budget-alerts";
import { dollars } from "../domain/dollars";
import { isId } from "../domain/form";
import { byHorse, lastMonths, monthOf, sumOf, type TotalRow } from "../domain/report";
import { AddButtons } from "./add-buttons";
import { LineRow } from "./line-row";
import { MoneyFrame } from "./money-frame";

type Search = { book?: string; vendor?: string; day?: string; amount?: string; category?: string };

/** What the address asks to fill in on the money out form. */
function startFrom(sp: Search) {
  const start = {
    vendor: sp.vendor?.slice(0, WORDS.name), day: isYmd(sp.day) ? sp.day : undefined,
    amount: /^\d+(\.\d{1,2})?$/.test(sp.amount ?? "") ? sp.amount : undefined, categoryId: isId(sp.category) ? sp.category : undefined,
  };
  return Object.values(start).some(Boolean) ? start : undefined;
}

export async function MoneyHomePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const [{ book, books }, tz] = await Promise.all([pickBook(sp.book), getTz()]);
  const today = todayIn(tz), tomorrow = addDays(today, 1), month = monthOf(today);
  const months = lastMonths(month, MONTHS_IN_YEAR + 1);
  const lastYear = months[0] ?? month, last = months[MONTHS_IN_YEAR - 1] ?? month;
  const [totals, recent, names, categories, billsOn, budgetsOn] = await Promise.all([
    bookTotals(book, `${lastYear}-01`, tomorrow), bookLines(book, { ...EVERY_DAY, limit: HOME_ROWS.recent }),
    horseNames(book), bookCategories(book), readLiveFlag("money_bills"), readLiveFlag("money_budgets"),
  ]);
  const { money_bill_ahead_days: ahead, money_budget_near_percent: near } = await liveNumbers(["money_bill_ahead_days", "money_budget_near_percent"]);
  const [extras, bills, budgets, found] = await Promise.all([
    lineExtras(recent.rows),
    billsOn && book.canChange ? billsDue(book, addDays(today, ahead), HOME_ROWS.bills) : null,
    budgetsOn && book.canChange ? bookBudgets(book) : null,
    book.key === OWN_BOOK ? foundCosts() : null,
  ]);
  const alerts = budgetAlerts(budgets?.rows ?? [], totals.rows, today, near).slice(0, HOME_ROWS.budgets);
  const of = (m: string) => totals.rows.filter((r) => monthOf(r.month) === m);
  const year = byHorse(totals.rows.filter((r) => r.month.startsWith(today.slice(0, today.indexOf("-"))) && r.direction === "out")).slice(0, HOME_ROWS.horses);
  const label = (categoryId: string | null) => categories.rows.find((c) => c.id === categoryId)?.label ?? "All spending";
  const failed = totals.state !== "ok" || recent.state !== "ok";
  const link = "inline-flex min-h-12 items-center font-semibold";

  return (
    <MoneyFrame title="Money" sub="What came in, what went out and what is due." section="home" path="/money" book={book} books={books}
      action={<AddButtons book={book} start={startFrom(sp)} />}>
      <TzCookie current={tz} />
      {failed ? <ErrorState title="Your money didn't load." body="It may be a weak signal. Reload the page to try again." /> : (
        <div className="grid gap-6">
          {found && found.rows.length > 0 && (
            <Card tone="cream">
              <p className="font-semibold">Costs paid in the app that aren&apos;t in your books: <span data-testid="found-count">{found.rows.length}</span></p>
              <Link href="/money/found" className={link}>Look at found costs</Link>
            </Card>
          )}
          {recent.total === 0 && (
            <EmptyState icon="database" title="Nothing written down yet" body="Add what you paid for vet, farrier, feed and more, and what came in. Costs you save on a care record show up here too." />
          )}
          {recent.total > 0 && (
            <section aria-labelledby="m-month">
              <h2 id="m-month" className="mb-3">{monthTitle(`${month}-01`)} so far</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                {([["in", "Money in"], ["out", "Money out"], ["left", "Left over"]] as const).map(([key, title]) => {
                  const figure = (rows: TotalRow[]) => (key === "left" ? sumOf(rows, "in") - sumOf(rows, "out") : sumOf(rows, key));
                  const now = figure(of(month));
                  return (
                    <Card key={key}>
                      <p className="text-muted">{title}</p>
                      <p className="num text-[28px] font-semibold" data-testid={`month-${key}`}>{dollars(now)}</p>
                      {([["Last month", last], ["A year ago", lastYear]] as const).map(([when, m]) => (
                        <p key={m} className="text-[14.5px] text-muted">{when} {dollars(figure(of(m)))}{key === "left" ? "" : `, ${changeWords(now, figure(of(m)))}`}</p>
                      ))}
                    </Card>
                  );
                })}
              </div>
            </section>
          )}
          {bills && bills.rows.length > 0 && (
            <section aria-labelledby="m-bills">
              <h2 id="m-bills" className="mb-2">Next bills due</h2>
              <ul className="grid gap-2">
                {bills.rows.map((b) => (
                  <li key={b.id} className="flex flex-wrap gap-x-4 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="long-text min-w-0 basis-full font-semibold sm:flex-1">{b.payee}</span>
                    <span className="flex-1 text-muted sm:flex-none">{b.dueOn < today ? "Overdue since" : "Pay by"} {longDate(b.dueOn)}</span>
                    <span className="num font-semibold">{dollars(b.cents)}</span>
                  </li>
                ))}
              </ul>
              <Link href={inBook("/money/bills", book)} className={link}>All bills</Link>
            </section>
          )}
          {alerts.length > 0 && (
            <section aria-labelledby="m-budgets">
              <h2 id="m-budgets" className="mb-2">Budgets to watch</h2>
              <ul className="grid gap-2">
                {alerts.map((a) => (
                  <li key={a.id} className="rounded-[14px] border border-gold-line bg-gold-soft px-4 py-3">
                    <span className="font-semibold">{a.over ? "Over budget" : "Nearly used"}: {label(a.categoryId)}{a.animalId ? `, ${names.get(a.animalId) ?? "A horse"}` : ""}</span>
                    <span className="num block">{dollars(a.spent)} of {dollars(a.cents)} this {a.period}</span>
                  </li>
                ))}
              </ul>
              <Link href={inBook("/money/budgets", book)} className={link}>All budgets</Link>
            </section>
          )}
          {recent.total > 0 && (
            <>
              <section aria-labelledby="m-last">
                <h2 id="m-last" className="mb-2">Last lines</h2>
                <ul className="grid gap-2">
                  {recent.rows.map((l) => <LineRow key={`${l.table}-${l.id}`} line={l} book={book} names={names} receipt={l.receiptPath ? extras.links[l.receiptPath] : undefined} fromCare={extras.fromCare.has(l.id)} />)}
                </ul>
                <Link href={inBook("/money/list", book)} className={link}>See everything in and out</Link>
              </section>
              {year.length > 0 && (
                <section aria-labelledby="m-horse">
                  <h2 id="m-horse" className="mb-2">Cost by horse</h2>
                  <Card>
                    <p className="mb-2 text-muted">Money out this year. A shared bill counts each horse&apos;s part.</p>
                    <ul className="grid gap-1">
                      {year.map((h) => (
                        <li key={h.key} className="flex gap-3"><span className="long-text min-w-0 flex-1">{h.key ? names.get(h.key) ?? "A horse" : "Not tied to a horse"}</span><span className="num font-semibold">{dollars(h.out)}</span></li>
                      ))}
                    </ul>
                  </Card>
                  <Link href={inBook("/money/reports", book)} className={link}>Full reports</Link>
                </section>
              )}
            </>
          )}
          <p className="flex flex-wrap gap-x-5">
            <Link href={inBook("/money/categories", book)} className={link}>Categories</Link>
            <Link href={inBook("/money/files", book)} className={link}>Bring in or download files</Link>
          </p>
        </div>
      )}
    </MoneyFrame>
  );
}
