import { Field, Select } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { addFoundAction } from "../actions/add-found";
import { skipFoundAction } from "../actions/skip-found";
import { bookCategories } from "../data/book-categories";
import { pickBook } from "../data/books";
import { foundCosts } from "../data/found-costs";
import { OWN_BOOK } from "../domain/book";
import { dollars } from "../domain/dollars";
import { ActButton } from "./act-button";
import { MoneyFrame } from "./money-frame";
import { SaveForm } from "./save-form";

export async function MoneyFoundPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const own = book.key === OWN_BOOK;
  const [found, categories] = own ? await Promise.all([foundCosts(), bookCategories(book)]) : [null, null];
  const options = categories?.rows.filter((c) => c.kind === "expense" && c.active) ?? [];

  return (
    <MoneyFrame title="Found costs" sub="Things you paid for elsewhere in the app that aren't in your books yet." section="more" path="/money/found" book={book} books={books}>
      {!found ? <EmptyState title="Found costs are for your own books" body="Pick My own books to see them." action={{ label: "Open my own books", href: "/money/found" }} />
        : found.state !== "ok" ? <ErrorState title="Found costs didn't load." body="Reload the page to try again." />
        : found.rows.length === 0 ? <EmptyState icon="check" title="Nothing waiting" body="Invoices, entry fees and other things you pay for in the app show here." action={{ label: "Back to Money", href: "/money" }} />
        : (
          <ul className="grid gap-3">
            {found.rows.map((c) => {
              const about = `${c.what} ${dollars(c.cents)} on ${longDate(c.day)}`;
              return (
                <li key={`${c.table}-${c.id}`}>
                  <Card className="grid gap-3">
                    <div className="flex flex-wrap items-baseline gap-x-4">
                      <span className="long-text min-w-0 basis-full font-semibold sm:flex-1">{c.what}{c.who ? `: ${c.who}` : ""}</span>
                      <span className="text-muted">{longDate(c.day)}</span>
                      <span className="num text-[18px] font-semibold">{dollars(c.cents)}</span>
                    </div>
                    <SaveForm action={addFoundAction} label="Add to my books" name={`Add ${about}`}>
                      <input type="hidden" name="table" value={c.table} />
                      <input type="hidden" name="id" value={c.id} />
                      <Field label="Category" htmlFor={`cat-${c.id}`}>
                        <Select id={`cat-${c.id}`} name="category" defaultValue={options.find((o) => !o.mine && o.key === c.categoryKey)?.id}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</Select>
                      </Field>
                    </SaveForm>
                    <div><ActButton action={skipFoundAction} fields={{ table: c.table, id: c.id }} label="Not mine to count" about={about} sure="Tap again to leave it out" /></div>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
    </MoneyFrame>
  );
}
