import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Sheet } from "@/components/care/sheet";
import { longDate } from "@/lib/care-dates";
import { listUnbilledExpenses } from "@/lib/data/invoices";
import { KIND_LABEL, type ExpenseKind } from "@/lib/expense-csv";
import { liveNumbers } from "@core/policy/live";
import { ErrorState } from "@core/ui/error-state";
import { pickBook } from "../data/books";
import { horseChoices } from "../data/horses";
import { loadInvoice } from "../data/invoice";
import { invoicePeople } from "../data/invoice-people";
import { inBook } from "../domain/book";
import { boxAmount } from "../domain/form";
import { ClientForm } from "./client-fields";
import { InvoiceForm, type FormStart } from "./invoice-form";
import { MoneyFrame } from "./money-frame";
import { NoBarnBooks } from "./no-barn-books";

/** A new invoice or estimate, or (with ?change=) a draft. */
export async function InvoiceFormPage({ searchParams }: { searchParams: Promise<{ book?: string; change?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const barn = book.canChange ? book.barnId : null;
  const title = sp.change ? "Change draft" : "New invoice";
  const frame = { title, section: "invoices", path: "/money/invoices/new", book, books } as const;
  if (!barn) return <MoneyFrame {...frame}><NoBarnBooks books={books} path="/money/invoices/new" /></MoneyFrame>;
  const [people, horses, unbilled, { money_client_terms_days: terms }] = await Promise.all([invoicePeople(barn), horseChoices(barn), listUnbilledExpenses(barn), liveNumbers(["money_client_terms_days"])]);
  let start: FormStart = { id: "", kind: "invoice", client: "", due: "", notes: "", lines: [] };
  if (sp.change) {
    const found = await loadInvoice(sp.change);
    const i = found.rows[0];
    if (found.state === "error") return <MoneyFrame {...frame}><ErrorState title="That draft didn't load." body="It may be a weak signal. Reload the page to try again." /></MoneyFrame>;
    if (!i || i.barnId !== barn || i.status !== "draft") notFound();
    start = {
      id: i.id, kind: i.kind, client: i.clientId ? `c:${i.clientId}` : `u:${i.clientUserId}`, due: i.dueOn ?? "", notes: i.notes ?? "",
      lines: i.lines.map((l, n) => ({ key: l.id ?? String(n), words: l.description, qty: String(l.qty), price: boxAmount(l.unitCents), horse: l.animalId ?? "", source: l.sourceKind, expense: i.expenseIds[n] ?? "", visit: l.careRecordId ?? "" })),
    };
  }
  const horseName = new Map(horses.map((h) => [h.id, h.name]));
  const pullable = unbilled.rows.map((e) => ({
    expense: e.id, price: boxAmount(e.cents), cents: e.cents, horse: e.animalId && horseName.has(e.animalId) ? e.animalId : "", day: longDate(e.date),
    words: [KIND_LABEL[e.kind as ExpenseKind] ?? "Expense", e.vendor].filter(Boolean).join(", "),
  }));
  const clients = people.clients.filter((c) => !c.archived_at || start.client === `c:${c.id}`);
  return (
    <MoneyFrame {...frame}>
      <div className="grid max-w-2xl gap-4">
        {people.failed && <ErrorState title="Your client list didn't load." body="It may be a weak signal. Reload the page to try again." />}
        <p className="text-muted"><span>Days a client has to pay, unless you pick a day:</span> <span className="num">{terms}</span></p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Sheet label="Add a client without an account" title="Add a client" variant="secondary"><ClientForm barn={barn} /></Sheet>
          <Link href={inBook("/money/clients", book)} className="inline-flex min-h-12 items-center font-semibold">All clients</Link>
        </div>
        <InvoiceForm key={start.id} barn={barn} bookKey={book.key} start={start} team={people.team} clients={clients} horses={horses} pullable={pullable} />
      </div>
    </MoneyFrame>
  );
}
