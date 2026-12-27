import "server-only";
import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { KIND_LABEL, type ExpenseKind } from "@/lib/expense-csv";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { markShare } from "../actions/share-mark";
import { pickBook } from "../data/books";
import { OWN_BOOK } from "../domain/book";
import { dollars } from "../domain/dollars";
import { ActButton } from "./act-button";
import { MoneyFrame } from "./money-frame";

type Share = {
  id: string; mine: boolean; other_id: string | null; other_name: string | null; animal_name: string | null; kind: string; vendor: string | null;
  spent_on: string; bill_cents: number | string; share_pct: number | string; amount_cents: number | string; status: "owed" | "said_paid" | "settled" | "waived";
};
type Status = Share["status"];
const WORDS: Record<Status, string> = { owed: "Still owed", said_paid: "They say it's paid", settled: "Settled", waived: "Let go" };
const MY_WORDS: Record<Status, string> = { ...WORDS, said_paid: "You said you paid" };
const isOpenShare = (s: Share) => s.status === "owed" || s.status === "said_paid";
type Move = { status: Status; label: string; sure?: string };

/** What each side may do with a part, the same rules the database holds. */
function moves(s: Share): Move[] {
  if (!s.mine) return s.status === "owed" ? [{ status: "said_paid", label: "I paid this" }] : s.status === "said_paid" ? [{ status: "owed", label: "Still owed" }] : [];
  if (!isOpenShare(s)) return [{ status: "owed", label: "Still owed" }];
  return [
    { status: "settled", label: "Mark settled" },
    { status: "waived", label: "Let it go", sure: "Tap again to let it go" },
    ...(s.status === "said_paid" ? [{ status: "owed", label: "Still owed" } satisfies Move] : []),
  ];
}

function People({ rows, id, title, none }: { rows: Share[]; id: string; title: string; none: string }) {
  const people = new Map<string, Share[]>();
  for (const s of rows) {
    const key = s.other_id ?? s.other_name ?? "";
    people.set(key, [...(people.get(key) ?? []), s]);
  }
  const item = (s: Share) => {
    const what = [KIND_LABEL[s.kind as ExpenseKind] ?? "Expense", s.vendor, s.animal_name].filter(Boolean).join(", ");
    return (
      <li key={s.id} data-testid="share" className="grid gap-2 border-t border-line pt-3">
        <div className="flex flex-wrap gap-x-3">
          <span className="long-text min-w-0 flex-1 basis-40">{what}<span className="block text-[14.5px] text-muted">{longDate(s.spent_on)} · {Number(s.share_pct)}% × {dollars(Number(s.bill_cents))}</span>
            <span className="block font-semibold">{(s.mine ? WORDS : MY_WORDS)[s.status]}</span></span>
          <span className="num font-semibold">{dollars(Number(s.amount_cents))}</span>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {moves(s).map((m) => <ActButton key={m.status} action={markShare} fields={{ share: s.id, status: m.status }} label={m.label} sure={m.sure} about={`${s.other_name ?? "Co-owner"}, ${what}`} />)}
        </div>
      </li>
    );
  };
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id}>{title}</h2>
      {rows.length === 0 ? <p className="text-muted">{none}</p> : [...people].map(([key, list]) => {
        const done = list.filter((s) => !isOpenShare(s));
        return (
          <Card key={key} className="grid gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="long-text min-w-0 flex-1 text-[17px]">{list[0]?.other_name ?? "Co-owner"}</h3>
              <span className="num text-[20px] font-semibold" data-testid="person-total">{dollars(list.filter(isOpenShare).reduce((n, s) => n + Number(s.amount_cents), 0))}</span>
            </div>
            <ul className="grid gap-3">{list.filter(isOpenShare).map(item)}</ul>
            {done.length > 0 && <details><summary className="min-h-12 cursor-pointer content-center font-semibold">Done</summary><ul className="mt-2 grid gap-3">{done.map(item)}</ul></details>}
          </Card>
        );
      })}
    </section>
  );
}

/** Co-owners' parts of bills, both ways. Own books only. */
export async function SharedPage({ searchParams }: { searchParams: Promise<{ book?: string }> }) {
  const sp = await searchParams;
  const { book, books } = await pickBook(sp.book);
  const on = await readLiveFlag("money_split_owners");
  const { sb } = await db();
  const r = on && book.key === OWN_BOOK ? await loadRows<Share>(sb.rpc("money_shares_list")) : null;
  return (
    <MoneyFrame title="Co-owners" sub="Parts of bills on horses you own with others." section="shared" path="/money/shared" book={book} books={books}>
      {!on ? <p>Splitting expenses with co-owners is switched off.</p> : !r ? (
        <p><span>Co-owner parts are kept in your own books.</span> <Link href="/money/shared" className="font-semibold">Open my own books</Link></p>
      ) : r.state === "error" ? <ErrorState title="Co-owner parts didn't load." body="It may be a weak signal. Reload the page to try again." /> : r.rows.length === 0 ? (
        <EmptyState icon="horse" title="Nothing shared yet" body="When an expense on a shared horse is split with its co-owners, each part shows here." />
      ) : (
        <div className="grid max-w-2xl gap-6">
          <People id="owed-you" title="Owed to you" none="Nobody owes you a part." rows={r.rows.filter((s) => s.mine)} />
          <People id="you-owe" title="You owe" none="You don't owe anyone a part." rows={r.rows.filter((s) => !s.mine)} />
        </div>
      )}
    </MoneyFrame>
  );
}
