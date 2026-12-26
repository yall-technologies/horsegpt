import { longDate } from "@/lib/care-dates";
import type { Entry } from "../data/books";
import { hoursText, money } from "../domain/format";

/** One kind of line in a printed book, oldest first, with its total. */
export function PrintLines({ title, rows }: { title: string; rows: Entry[] }) {
  if (rows.length === 0) return null;
  const minutes = rows.reduce((n, e) => n + (e.minutes ?? 0), 0), cents = rows.reduce((n, e) => n + Number(e.cents ?? 0), 0);
  return (
    <section className="grid gap-1">
      <h2>{title}</h2>
      <ul className="divide-y divide-line border-y border-line">
        {[...rows].reverse().map((e) => <li key={e.id} className="py-1 long-text">{[longDate(e.day), e.what, e.minutes && hoursText(e.minutes), e.cents && money(Number(e.cents)), e.place].filter(Boolean).join(". ")}</li>)}
      </ul>
      {(minutes > 0 || cents > 0) && <p><strong>Total: {[minutes > 0 && hoursText(minutes), cents > 0 && money(cents)].filter(Boolean).join(", ")}</strong></p>}
    </section>
  );
}
