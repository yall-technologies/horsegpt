import { Sheet } from "@/components/care/sheet";
import { liveText } from "@core/policy/live";
import { Badge } from "@core/ui/badge";
import { ErrorState } from "@core/ui/error-state";
import { showCategoryAction } from "../actions/show-category";
import { bookCategories } from "../data/book-categories";
import { pickBook } from "../data/books";
import { parseTaxLines } from "../domain/categories";
import { ActButton } from "./act-button";
import { CategoryForm } from "./category-form";
import { MoneyFrame } from "./money-frame";

export async function MoneyCategoriesPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const [categories, income, expense, note] = await Promise.all([bookCategories(book), liveText("money_income_lines"), liveText("money_expense_lines"), liveText("money_tax_note")]);
  const lines = { income: parseTaxLines(income), expense: parseTaxLines(expense) };

  return (
    <MoneyFrame title="Categories" sub="What money is for, and the tax line it goes on." section="more" path="/money/categories" book={book} books={books}
      action={book.canChange ? <Sheet label="Add a category" title="Add a category"><CategoryForm barnId={book.barnId} lines={lines} /></Sheet> : undefined}>
      <p role="note" className="mb-4 text-muted">{note}</p>
      {categories.state !== "ok" ? <ErrorState title="Categories didn't load." body="Reload the page to try again." /> : (["expense", "income"] as const).map((kind) => (
        <section key={kind} aria-labelledby={`c-${kind}`} className="mb-7">
          <h2 id={`c-${kind}`} className="mb-2">{kind === "expense" ? "Money out" : "Money in"}</h2>
          <ul className="grid gap-2">
            {categories.rows.filter((c) => c.kind === kind).sort((a, b) => Number(b.mine) - Number(a.mine)).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-2">
                <span className="long-text min-w-0 flex-1 font-semibold">{c.label}</span>
                <span className="text-[14.5px] text-muted">{c.taxLine ? `Line ${c.taxLine}` : "No tax line"}</span>
                {c.mine ? <Badge tone="teal">Your own</Badge> : <Badge>Shared</Badge>}
                {!c.active && <Badge tone="warn">Hidden</Badge>}
                {c.mine && book.canChange && (
                  <span className="flex flex-wrap items-start gap-2">
                    <Sheet label={<>Change<span className="sr-only"> {c.label}</span></>} title="Change category" icon="settings" variant="secondary"><CategoryForm category={c} barnId={book.barnId} lines={lines} /></Sheet>
                    <ActButton action={showCategoryAction} fields={{ id: c.id, show: c.active ? "0" : "1" }} label={c.active ? "Hide" : "Show"} about={c.label} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </MoneyFrame>
  );
}
