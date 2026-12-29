import { Sheet } from "@/components/care/sheet";
import { addDays, longDate } from "@/lib/care-dates";
import { ErrorState } from "@core/ui/error-state";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { equalSplit } from "@/lib/expense-csv";
import { monthRows, parseRecurring } from "@/lib/money-plus";
import { liveNumbers } from "@core/policy/live";
import { dropBillAction } from "../actions/drop-bill";
import { reopenBillAction } from "../actions/reopen-bill";
import { saveBillAction } from "../actions/save-bill";
import { YMD } from "../config/money-limits";
import { listBills, type Bill } from "../data/bills";
import { bookCategories } from "../data/book-categories";
import { horseChoices, horseNames } from "../data/horses";
import type { Book } from "../domain/book";
import { dollars } from "../domain/dollars";
import { ActButton } from "./act-button";
import { BillFields, type BillChoices } from "./bill-fields";
import { BillRow } from "./bill-row";
import { CashForecast } from "./cash-forecast";
import { SaveForm } from "./save-form";

/** The bills this set of books has to pay: late ones, then the ones coming soon, then the rest, then the finished ones. */
export async function BillsToPay({ book, today }: { book: Book; today: string }) {
  const n = await liveNumbers(["money_bill_ahead_days", "money_bill_remind_days", "money_list_shown"]);
  const [open, done, categories, names, horses] = await Promise.all([
    listBills(book, "open", n.money_list_shown), listBills(book, "done", n.money_list_shown), bookCategories(book), horseNames(book),
    book.canChange ? horseChoices(book.barnId) : Promise.resolve([]),
  ]);
  const choices: BillChoices | null = book.canChange ? { categories: categories.rows, horses, barnId: book.barnId, remindDays: n.money_bill_remind_days } : null;
  const soonBy = addDays(today, n.money_bill_ahead_days);
  const label = new Map(categories.rows.map((c) => [c.id, c.label]));
  const words = (b: Bill) => ({ category: b.categoryId ? label.get(b.categoryId) ?? null : null, horses: b.horses.map((h) => names.get(h)).filter(Boolean).join(", ") });
  const repeating = parseRecurring(JSON.stringify(open.rows.filter((b) => b.repeats !== "none").map((b) => ({
    id: b.id, label: b.payee, kind: "other", cents: b.amountCents, vendor: b.payee, day: b.dueDay, horses: b.horses,
  }))));
  const stillDue = monthRows(repeating, today.slice(0, YMD.month), done.rows.map((b) => b.notes ?? ""), equalSplit);
  const groups = [
    { key: "late", title: "Late", rows: open.rows.filter((b) => b.dueOn < today) },
    { key: "soon", title: "Due soon", rows: open.rows.filter((b) => b.dueOn >= today && b.dueOn <= soonBy) },
    { key: "later", title: "Later", rows: open.rows.filter((b) => b.dueOn > soonBy) },
  ].filter((g) => g.rows.length);
  return (
    <section aria-labelledby="to-pay" className="mb-8 grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="to-pay" className="min-w-0 flex-1">Bills to pay</h2>
        {choices && open.state === "ok" && (
          <Sheet label="Add a bill" title="Add a bill">
            <SaveForm action={saveBillAction} label="Save bill" name="Add a bill"><BillFields choices={choices} /></SaveForm>
          </Sheet>
        )}
      </div>
      {stillDue.length > 0 && <p className="text-muted">{stillDue.length === 1 ? "1 repeating bill is still due this month." : `${stillDue.length} repeating bills are still due this month.`}</p>}
      {open.state === "missing" ? <NotSwitchedOn what="Bills to pay" />
        : open.state === "error" || done.state === "error" ? <ErrorState title="The bills to pay didn't load." body="It may be a weak signal. Reload the page to try again." />
          : groups.length === 0 ? <p className="text-muted">No bills waiting to be paid.</p>
            : groups.map((g) => (
              <div key={g.key} className="grid gap-2">
                <h3 className="text-[18px] font-semibold">{g.title}</h3>
                <ul className="grid gap-3">{g.rows.map((b) => <BillRow key={b.id} bill={b} words={words(b)} late={g.key === "late"} today={today} choices={choices} />)}</ul>
              </div>
            ))}
      {done.rows.length > 0 && (
        <details className="rounded-[14px] border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Finished bills</summary>
          <ul className="grid gap-3 pb-4">
            {done.rows.map((b) => (
              <li key={b.id} data-testid="finished" className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
                <span className="long-text min-w-0 basis-full font-semibold sm:flex-1">{b.payee}</span>
                <span className="flex flex-wrap gap-x-2 text-[15px] text-muted">
                  {b.status === "paid" ? <><span>Paid</span><span>{b.paidOn ? longDate(b.paidOn) : ""}</span></> : <><span>Skipped, was due</span><span>{longDate(b.dueOn)}</span></>}
                </span>
                <span className="num font-semibold">{dollars(b.amountCents)}</span>
                {choices && (
                  <span className="flex w-full flex-wrap items-start gap-2">
                    <ActButton action={reopenBillAction} fields={{ id: b.id }} label="Open it again" about={b.payee} sure="Tap again to open it" />
                    <ActButton action={dropBillAction} fields={{ id: b.id }} label="Remove" about={b.payee} sure="Tap again to remove" />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {open.state === "ok" && <CashForecast book={book} bills={open.rows} today={today} />}
    </section>
  );
}
