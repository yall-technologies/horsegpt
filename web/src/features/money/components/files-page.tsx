import { Field, TextInput } from "@/components/care/fields";
import { isYmd, longDate, todayIn } from "@/lib/care-dates";
import { LAYOUTS } from "@/lib/expense-csv";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { pickBook } from "../data/books";
import { OWN_BOOK } from "../domain/book";
import { ImportForm } from "./import-form";
import { MoneyFrame } from "./money-frame";

export async function MoneyFilesPage({ searchParams }: { searchParams: Promise<{ book?: string; from?: string; to?: string }> }) {
  const sp = await searchParams;
  const [{ book, books }, tz, note] = await Promise.all([pickBook(sp.book), getTz(), liveText("money_tax_note")]);
  const today = todayIn(tz);
  const from = isYmd(sp.from) ? sp.from : `${today.slice(0, today.indexOf("-"))}-01-01`, to = isYmd(sp.to) ? sp.to : today;
  const href = (layout: string) => `/money/export?${new URLSearchParams({ layout, from, to, ...(book.key === OWN_BOOK ? {} : { book: book.key }) })}`;
  const link = "inline-flex min-h-12 items-center font-semibold";

  return (
    <MoneyFrame title="Files" sub="Bring money lines in from a file, or download them for QuickBooks, Xero or your accountant." section="more" path="/money/files" book={book} books={books}>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-[19px]">Download</h2>
          <form method="get" action="/money/files" aria-label="Dates to download" className="mb-3 flex flex-wrap items-end gap-2">
            {book.key !== OWN_BOOK && <input type="hidden" name="book" value={book.key} />}
            <Field label="From" htmlFor="d-from"><TextInput id="d-from" name="from" type="date" defaultValue={from} /></Field>
            <Field label="To" htmlFor="d-to"><TextInput id="d-to" name="to" type="date" defaultValue={to} /></Field>
            <Button type="submit">Use these dates</Button>
          </form>
          <p className="mb-3 text-muted">Money in and out from {longDate(from)} to {longDate(to)}, as a CSV file.</p>
          <ul className="grid gap-3">
            {LAYOUTS.map((l) => (
              <li key={l.key}><a href={href(l.key)} download className={link}>Download for {l.label}</a><span className="block text-[14.5px] text-muted">{l.help}</span></li>
            ))}
            <li><a href={href("schedulef")} download className={link}>Download Schedule F summary</a><span className="block text-[14.5px] text-muted">The business part, sorted into Schedule F lines. {note}</span></li>
          </ul>
        </Card>
        {book.canChange && (
          <Card>
            <h2 className="mb-1 text-[19px]">Import expenses</h2>
            <p className="mb-3 text-muted">Add expenses from a file. Ones already here (same day, amount and name) are skipped.</p>
            <ImportForm book={book.key} />
          </Card>
        )}
      </div>
    </MoneyFrame>
  );
}
