import { liveNumbers } from "@core/policy/live";
import { CENTS } from "../config/money-limits";
import { contractorsOver } from "../data/contractors";
import type { Book } from "../domain/book";
import { dollars } from "../domain/dollars";

/** Contractors paid enough in the year that a form may be due. Crew pay is only shown to people who can change the books. */
export async function ContractorList({ book, year }: { book: Book; year: string }) {
  const [list, { money_1099_dollars: from }] = await Promise.all([contractorsOver(book, year), liveNumbers(["money_1099_dollars"])]);
  return (
    <section aria-labelledby="y-crew">
      <h2 id="y-crew" className="mb-1 text-[19px]">Contractors you paid</h2>
      <p className="mb-2 text-muted">Crew marked as contractors who were paid at least {dollars(from * CENTS)} in the year.</p>
      {list.state === "error" ? <p role="alert">Crew pay didn&apos;t load. Reload the page to try again.</p>
        : list.rows.length === 0 ? <p>No contractor reached that amount.</p> : (
          <ul className="grid gap-1">
            {list.rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-line py-1.5">
                <span className="long-text font-semibold">{c.name}</span>
                <span className="num">{dollars(c.cents)}</span>
                <span className="basis-full text-[14.5px]">May need a 1099-NEC. {c.formOnFile ? "Their form is on file." : "No form on file yet."}</span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
