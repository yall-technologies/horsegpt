import "server-only";
import { Field, TextInput } from "@/components/care/fields";
import { addDays, longDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { Card } from "@core/ui/card";
import { closeBooks } from "../actions/close-books";
import { pickBook } from "../data/books";
import { YMD } from "../config/money-limits";
import { ActButton } from "./act-button";
import { MoneyFrame } from "./money-frame";
import { SaveForm } from "./save-form";

export async function ClosePage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, tz] = await Promise.all([pickBook(sp.book), getTz()]);
  const today = todayIn(tz);
  const endOfLastMonth = addDays(`${today.slice(0, YMD.month)}-01`, -1);
  return (
    <MoneyFrame title="Close a month" section="more" path="/money/close" book={book} books={books}>
      <div className="grid max-w-xl gap-4">
        <p>Closing locks every amount on or before the day you pick, so nothing you already gave your accountant can change.</p>
        <Card>
          <h2 className="mb-2 text-[19px]" data-testid="closed-through">{book.closedThrough ? <>Closed through {longDate(book.closedThrough)}</> : "Nothing is closed"}</h2>
          {book.canChange && (
            <div className="grid gap-4">
              {book.closedThrough && <div><ActButton action={closeBooks} fields={{ book: book.key, open: "yes" }} label="Open again" sure="Tap again to open" about={book.name} /></div>}
              <SaveForm key={`${book.key}-${book.closedThrough}`} action={closeBooks} name="Close through a day" label="Close the books">
                <input type="hidden" name="book" value={book.key} />
                <Field label="Close through" htmlFor="c-day" hint="Only days that are over can be closed.">
                  <TextInput id="c-day" name="through" type="date" defaultValue={endOfLastMonth} max={addDays(today, -1)} required />
                </Field>
              </SaveForm>
            </div>
          )}
        </Card>
      </div>
    </MoneyFrame>
  );
}
