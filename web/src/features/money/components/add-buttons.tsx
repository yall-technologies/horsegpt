import { Sheet } from "@/components/care/sheet";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { bookCategories } from "../data/book-categories";
import { horseChoices } from "../data/horses";
import type { Book } from "../domain/book";
import { ExpenseForm, type ExpenseStart } from "./expense-form";
import { IncomeForm } from "./income-form";

/** The two things people do most, for books they can change. start fills the money out form and opens it. */
export async function AddButtons({ book, start }: { book: Book; start?: ExpenseStart }) {
  if (!book.canChange) return null;
  const [categories, horses, moneyIn, tz] = await Promise.all([bookCategories(book), horseChoices(book.barnId), readLiveFlag("money_books"), getTz()]);
  const today = todayIn(tz);
  const of = (kind: "income" | "expense") => categories.rows.filter((c) => c.kind === kind && c.active).map((c) => ({ id: c.id, label: c.label, key: c.key }));
  return (
    <div className="flex flex-wrap gap-2">
      <Sheet label="Add money out" title="Add money out" variant="primary" startOpen={Boolean(start)}>
        <ExpenseForm horses={horses} today={today} categories={of("expense")} barnId={book.barnId} start={start} />
      </Sheet>
      {moneyIn && (
        <Sheet label="Add money in" title="Add money in" variant="secondary">
          <IncomeForm horses={horses} today={today} categories={of("income")} barnId={book.barnId} />
        </Sheet>
      )}
    </div>
  );
}
