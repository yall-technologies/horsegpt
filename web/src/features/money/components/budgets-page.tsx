import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { addDays, monthTitle, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { budgetRows, parseBudgets } from "@/lib/money-plus";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ErrorState } from "@core/ui/error-state";
import { pickBook } from "../data/books";
import { bookCategories } from "../data/book-categories";
import { listBudgets } from "../data/budgets";
import { listGoals } from "../data/goals";
import { horseChoices, horseNames } from "../data/horses";
import { bookTotals } from "../data/totals";
import { YMD } from "../config/money-limits";
import { sumOf, type TotalRow } from "../domain/report";
import { AddBudget, BudgetList, type BudgetRowView } from "./budgets-list";
import { AddGoal, GoalList } from "./goals-list";
import { MoneyFrame } from "./money-frame";

const PAST_MONTH_END = 31;

export async function BudgetsPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, tz, on] = await Promise.all([pickBook(sp.book), getTz(), readLiveFlag("money_budgets")]);
  const frame = { title: "Budgets", section: "budgets" as const, path: "/money/budgets", book, books };
  if (!on) return <MoneyFrame {...frame}><p className="text-muted">Budgets and goals are switched off right now.</p></MoneyFrame>;
  const today = todayIn(tz);
  const monthStart = `${today.slice(0, YMD.month)}-01`;
  // The day before the first of next month.
  const monthEnd = addDays(`${addDays(monthStart, PAST_MONTH_END).slice(0, YMD.month)}-01`, -1);
  const year = today.slice(0, YMD.year);
  const [budgets, goals, month, wholeYear, categories, names, horses, n] = await Promise.all([
    listBudgets(book), listGoals(book), bookTotals(book, monthStart, monthEnd), bookTotals(book, `${year}-01-01`, `${year}-12-31`),
    bookCategories(book), horseNames(book), book.canChange ? horseChoices(book.barnId) : Promise.resolve([]), liveNumbers(["money_budget_near_percent"]),
  ]);
  const label = new Map(categories.rows.map((c) => [c.id, c.label]));
  const spent = (rows: TotalRow[], animalId: string | null, categoryId: string | null) =>
    sumOf(rows.filter((r) => (!animalId || r.animalId === animalId) && (!categoryId || r.categoryId === categoryId)), "out");
  const rows: BudgetRowView[] = budgets.rows.map((b) => ({
    ...b, spentCents: spent((b.period === "month" ? month : wholeYear).rows, b.animalId, b.categoryId),
    category: b.categoryId ? label.get(b.categoryId) ?? "Other" : null, horse: b.animalId ? names.get(b.animalId) ?? "A horse" : null,
  }));
  const monthBudgets = parseBudgets(JSON.stringify(Object.fromEntries(rows.filter((b) => b.period === "month").map((b) => [b.categoryId ?? b.id, b.amountCents]))));
  const overBudget = budgetRows(new Map(rows.filter((b) => b.period === "month").map((b) => [b.categoryId ?? b.id, b.spentCents])), monthBudgets).filter((r) => r.state === "over");
  // A total that didn't load would read as nothing spent, so the budgets are not shown at all then.
  const failed = budgets.state === "error" || month.state === "error" || wholeYear.state === "error";
  return (
    <MoneyFrame {...frame} sub="What you want to spend, and what you're saving for.">
      <TzCookie current={tz} />
      <section aria-labelledby="bud-h" className="mb-8 grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="bud-h" className="min-w-0 flex-1">Budgets</h2>
          {book.canChange && budgets.state === "ok" && <AddBudget categories={categories.rows} horses={horses} barnId={book.barnId} />}
        </div>
        <p className="text-muted">{monthTitle(today)}</p>
        {overBudget.length > 0 && <p role="status">{overBudget.length === 1 ? "1 budget is over this month." : `${overBudget.length} budgets are over this month.`}</p>}
        {budgets.state === "missing" ? <NotSwitchedOn what="Budgets" />
          : failed ? <ErrorState title="Your budgets didn't load." body="It may be a weak signal. Reload the page to try again." />
            : rows.length === 0 ? <p className="text-muted">No budgets yet. A budget shows how much of it you have used.</p>
              : <BudgetList rows={rows} nearPercent={n.money_budget_near_percent} canChange={book.canChange} />}
      </section>
      <section aria-labelledby="goal-h" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="goal-h" className="min-w-0 flex-1">Saving for</h2>
          {book.canChange && goals.state === "ok" && <AddGoal horses={horses} barnId={book.barnId} />}
        </div>
        {goals.state === "missing" ? <NotSwitchedOn what="Goals" />
          : goals.state === "error" ? <ErrorState title="Your goals didn't load." body="It may be a weak signal. Reload the page to try again." />
            : goals.rows.length === 0 ? <p className="text-muted">No goals yet. Add one for a trailer, a futurity fee or anything else.</p>
              : <GoalList goals={goals.rows} horses={names} today={today} canChange={book.canChange} />}
      </section>
    </MoneyFrame>
  );
}
