import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { isYmd } from "@/lib/care-dates";
import { liveNumbers } from "@core/policy/live";
import { Button, ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { bookCategories } from "../data/book-categories";
import { pickBook } from "../data/books";
import { horseNames } from "../data/horses";
import { lineExtras } from "../data/line-files";
import { bookLines } from "../data/lines";
import { EVERY_DAY, FIND_WORDS } from "../config/books-limits";
import { EXPORT_ROWS } from "../config/money-limits";
import { inBook, OWN_BOOK } from "../domain/book";
import { isId } from "../domain/form";
import { AddButtons } from "./add-buttons";
import { LineRow } from "./line-row";
import { MoneyFrame } from "./money-frame";

type Search = { book?: string; dir?: string; category?: string; horse?: string; from?: string; to?: string; q?: string; more?: string };

export async function MoneyListPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const direction = sp.dir === "in" || sp.dir === "out" ? sp.dir : null;
  const category = isId(sp.category) ? sp.category : null;
  const horse = isId(sp.horse) ? sp.horse : null;
  const from = isYmd(sp.from) ? sp.from : "", to = isYmd(sp.to) ? sp.to : "";
  const find = String(sp.q ?? "").slice(0, FIND_WORDS);
  const { money_list_shown: step } = await liveNumbers(["money_list_shown"]);
  const more = Math.min(Math.max(0, Math.floor(Number(sp.more) || 0)), EXPORT_ROWS);
  const limit = Math.min(step * (more + 1), EXPORT_ROWS);
  const [lines, categories, names] = await Promise.all([
    bookLines(book, { from: from || EVERY_DAY.from, to: to || EVERY_DAY.to, direction, category, horse, find, limit }), bookCategories(book), horseNames(book),
  ]);
  const extras = await lineExtras(lines.rows);
  const filtered = Boolean(direction || category || horse || from || to || find);
  const asked = new URLSearchParams(Object.entries({ dir: direction, category, horse, from, to, q: find }).filter((e): e is [string, string] => Boolean(e[1])));
  asked.set("more", String(more + 1));

  return (
    <MoneyFrame title="In and out" sub="Every line of money in these books, newest first." section="list" path="/money/list" book={book} books={books} action={<AddButtons book={book} />}>
      <details open={filtered} className="mb-5 rounded-[14px] border border-line bg-card px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Search and filters</summary>
        <form method="get" action="/money/list" role="search" aria-label="Filter the lines" className="grid gap-3 pb-4 sm:grid-cols-2 lg:grid-cols-3">
          {book.key !== OWN_BOOK && <input type="hidden" name="book" value={book.key} />}
          <Field label="Search" htmlFor="f-q"><TextInput id="f-q" name="q" defaultValue={find} maxLength={FIND_WORDS} autoComplete="off" /></Field>
          <Field label="In or out" htmlFor="f-dir"><Select id="f-dir" name="dir" defaultValue={direction ?? ""}><option value="">Both</option><option value="in">Money in</option><option value="out">Money out</option></Select></Field>
          <Field label="Category" htmlFor="f-cat"><Select id="f-cat" name="category" defaultValue={category ?? ""}><option value="">All categories</option>{categories.rows.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Horse" htmlFor="f-horse"><Select id="f-horse" name="horse" defaultValue={horse ?? ""}><option value="">All horses</option><HorseOptions horses={[...names].map(([id, name]) => ({ id, name }))} /></Select></Field>
          <Field label="From" htmlFor="f-from"><TextInput id="f-from" name="from" type="date" defaultValue={from} /></Field>
          <Field label="To" htmlFor="f-to"><TextInput id="f-to" name="to" type="date" defaultValue={to} /></Field>
          <div className="flex flex-wrap items-end gap-2">
            <Button type="submit" variant="primary">Show these</Button>
            {filtered && <ButtonLink href={inBook("/money/list", book)}>Clear</ButtonLink>}
          </div>
        </form>
      </details>
      {lines.state !== "ok" ? <ErrorState title="The lines didn't load." body="It may be a weak signal. Reload the page to try again." /> : lines.rows.length === 0 ? (
        <EmptyState icon="database" title={filtered ? "Nothing matches" : "Nothing written down yet"} body={filtered ? "Try other dates or words, or clear the filters." : "Money you add shows here, and so do costs saved on care records."} />
      ) : (
        <>
          <p className="mb-2 text-muted" role="status"><span data-testid="line-count">{lines.total}</span> {lines.total === 1 ? "line" : "lines"}</p>
          <ul className="grid gap-2">
            {lines.rows.map((l) => <LineRow key={`${l.table}-${l.id}`} line={l} book={book} names={names} receipt={l.receiptPath ? extras.links[l.receiptPath] : undefined} fromCare={extras.fromCare.has(l.id)} />)}
          </ul>
          {lines.total > lines.rows.length && (limit < EXPORT_ROWS
            ? <p className="mt-3"><ButtonLink href={inBook(`/money/list?${asked}`, book)} scroll={false}>Show more</ButtonLink></p>
            : <p className="mt-3 text-muted">Pick dates or search to see older lines.</p>)}
        </>
      )}
      <p className="mt-6"><Link href={inBook("/money/files", book)} className="inline-flex min-h-12 items-center font-semibold">Bring in or download files</Link></p>
    </MoneyFrame>
  );
}
