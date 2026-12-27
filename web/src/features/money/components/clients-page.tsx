import "server-only";
import { Sheet } from "@/components/care/sheet";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { archiveClient } from "../actions/client-archive";
import { pickBook } from "../data/books";
import { invoicePeople, type OwnClient } from "../data/invoice-people";
import { ActButton } from "./act-button";
import { ClientForm } from "./client-fields";
import { MoneyFrame } from "./money-frame";
import { NoBarnBooks } from "./no-barn-books";

/** The barn's own client list: people it bills who have no account here. */
export async function ClientsPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const barn = book.canChange ? book.barnId : null;
  const people = barn ? await invoicePeople(barn) : null;
  const active = (people?.clients ?? []).filter((c) => !c.archived_at);
  const away = (people?.clients ?? []).filter((c) => c.archived_at);
  const row = (c: OwnClient) => (
    <li key={c.id} data-testid="client" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div><h3 className="long-text text-[17px]">{c.name}</h3>
        <p className="long-text text-[15px] text-muted">{[c.email, c.phone, c.address].filter(Boolean).join(" · ")}</p>
        {c.notes && <p className="long-text text-[15px]">{c.notes}</p>}</div>
      <div className="flex flex-wrap items-start gap-3">
        {!c.archived_at && <Sheet label="Change" title="Change client" icon="user" variant="secondary"><ClientForm barn={barn ?? ""} client={c} /></Sheet>}
        <ActButton action={archiveClient} fields={{ id: c.id, back: c.archived_at ? "1" : "" }} label={c.archived_at ? "Bring back" : "Put away"} sure={c.archived_at ? undefined : "Tap again to put away"} about={c.name} />
      </div>
    </li>
  );
  return (
    <MoneyFrame title="Clients" sub="People you bill who have no account here." section="invoices" path="/money/clients" book={book} books={books}
      action={barn ? <Sheet label="Add a client" title="Add a client"><ClientForm barn={barn} /></Sheet> : undefined}>
      {!people ? <NoBarnBooks books={books} path="/money/clients" /> : people.failed ? (
        <ErrorState title="Your client list didn't load." body="It may be a weak signal. Reload the page to try again." />
      ) : (
        <div className="grid max-w-2xl gap-4">
          {active.length === 0 ? <EmptyState icon="user" title="No clients here yet" body="Add someone who pays the barn but has no account." /> : <ul className="grid gap-3">{active.map(row)}</ul>}
          {away.length > 0 && <details><summary className="min-h-12 cursor-pointer content-center font-semibold">Put away</summary><ul className="mt-2 grid gap-3">{away.map(row)}</ul></details>}
        </div>
      )}
    </MoneyFrame>
  );
}
