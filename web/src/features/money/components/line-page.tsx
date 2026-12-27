import { notFound } from "next/navigation";
import Link from "next/link";
import { addDays, longDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { LinkEditor } from "@features/uploads-documents";
import { linksFor } from "@features/uploads-documents/server";
import { removeLineAction } from "../actions/remove-line";
import { splitOwnersAction } from "../actions/split-owners";
import { bookCategories } from "../data/book-categories";
import { pickBook } from "../data/books";
import { horseChoices, horseNames } from "../data/horses";
import { filesOnLine } from "../data/line-files";
import { oneLine } from "../data/one-line";
import { inBook } from "../domain/book";
import { dollars } from "../domain/dollars";
import { isId } from "../domain/form";
import { ActButton } from "./act-button";
import { ExpenseLineForm } from "./expense-line-form";
import { IncomeLineForm } from "./income-line-form";
import { MoneyFrame } from "./money-frame";
import { ReceiptAttach } from "./receipt-button";

export async function MoneyLinePage({ params, searchParams }: { params: Promise<{ table: string; id: string }>; searchParams: Promise<{ book?: string }> }) {
  const [{ table, id }, sp] = await Promise.all([params, searchParams]);
  if ((table !== "expenses" && table !== "barnledger_entries") || !isId(id)) notFound();
  const { book, books } = await pickBook(sp.book);
  const categories = await bookCategories(book);
  const line = await oneLine(book, table, id, categories.rows);
  const out = table === "expenses";
  const frame = (body: React.ReactNode) => (
    <MoneyFrame title={out ? "Change money out" : "Change money in"} section="list" path="/money/list" book={book} books={books}>
      <p className="mb-3"><Link href={inBook("/money/list", book)} className="inline-flex min-h-12 items-center font-semibold">Back to in and out</Link></p>
      {body}
    </MoneyFrame>
  );
  if (line === "error") return frame(<ErrorState title="That line didn't load." body="It may be a weak signal. Reload the page to try again." />);
  if (!line || !book.canChange) return frame(<EmptyState title="That line isn't here" body="It may have been removed, or these books can only be looked at." />);
  const about = `${categories.rows.find((c) => c.id === line.categoryId)?.label ?? "Other"} ${dollars(line.cents)} on ${longDate(line.day)}`;
  if (book.closedThrough && line.day <= book.closedThrough) {
    return frame(<EmptyState title="That month is closed" body={<>{about}. To change it, open the month again first.</>} action={{ label: "Close a month", href: inBook("/money/close", book) }} />);
  }
  if (line.fromMarket) return frame(<EmptyState title="This came from a Marketplace sale" body={<>{about}. It is changed where the sale happened, not here.</>} />);
  const [own, names, kept, tz, splitOn, linked] = await Promise.all([
    horseChoices(book.barnId), horseNames(book), filesOnLine(table, id, line.receiptPath), getTz(), readLiveFlag("money_split_owners"),
    out ? linksFor("expense", [id]) : null,
  ]);
  const horses = [...own, ...line.parts.filter((p) => !own.some((h) => h.id === p.animalId)).map((p) => ({ id: p.animalId, name: names.get(p.animalId) ?? "Horse" }))];
  const options = categories.rows.filter((c) => c.kind === (out ? "expense" : "income") && (c.active || c.id === line.categoryId)).map((c) => ({ id: c.id, label: c.label }));
  const today = addDays(todayIn(tz), 1);

  return frame(
    <div className="grid gap-6">
      {line.fromCare && <p role="note" className="rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3">This came from a care record. Changing it here does not change the record.</p>}
      <Card>{out ? <ExpenseLineForm line={line} horses={horses} categories={options} today={today} /> : <IncomeLineForm line={line} horses={horses} categories={options} today={today} />}</Card>
      {(kept.files.length > 0 || line.receiptPath || out) && (
        <section aria-labelledby="l-files">
          <h2 id="l-files" className="mb-2">Files</h2>
          {kept.receipt ? <p><a href={kept.receipt} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">View receipt</a></p> : line.receiptPath ? <p>Receipt saved.</p> : <ReceiptAttach id={id} label={about} />}
          <ul>
            {kept.files.map((f) => <li key={f.id}>{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">{f.name}</a> : f.name}</li>)}
          </ul>
          {linked && <LinkEditor source="expense" sourceId={id} initial={linked.get(id) ?? []} path="/money" />}
        </section>
      )}
      {out && splitOn && line.parts.length > 0 && (
        <section aria-labelledby="l-split">
          <h2 id="l-split" className="mb-1">Split with co-owners</h2>
          <p className="mb-2 text-muted">Works out what each co-owner owes by their share of the horse, and tells them. No money moves.</p>
          <ActButton action={splitOwnersAction} fields={{ id }} label="Split with co-owners" about={about} sure="Tap again to split and tell them" />
          <p><Link href={inBook("/money/shared", book)} className="inline-flex min-h-12 items-center font-semibold">See co-owners&apos; parts</Link></p>
        </section>
      )}
      <div><ActButton action={removeLineAction} fields={{ id, table }} label="Remove" about={about} sure="Tap again to remove" next={inBook("/money/list", book)} variant="danger" /></div>
    </div>,
  );
}
