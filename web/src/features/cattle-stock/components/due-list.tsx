import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { dueWords, shortDate } from "@/lib/care-dates";
import type { Due } from "../domain/types";

const FIRST = 5;
/** Care that is late or coming up, each line opening that animal's health tab. */
export function DueList({ rows, failed, days, today }: { rows: Due[]; failed: boolean; days: number; today: string }) {
  const line = (d: Due) => (
    <li key={d.id}>
      <Link href={`/stock/${d.stock_id}?tab=health`} className="flex min-h-11 flex-wrap items-center gap-x-2 px-3 py-2 text-ink no-underline hover:bg-side hover:text-ink">
        <span className="font-semibold long-text">Tag {d.tag}</span>
        <span className="min-w-0 flex-1 long-text">{[d.kind, d.product].filter(Boolean).join(", ")}</span>
        <span className={`flex items-center gap-1.5 font-semibold ${d.next_due_on < today ? "text-error" : "text-muted"}`}>
          {d.next_due_on < today && <Icon name="alert" size={20} />}{dueWords(d.next_due_on, today)}, {shortDate(d.next_due_on, today)}
        </span>
      </Link>
    </li>
  );
  const list = "divide-y divide-line rounded-[12px] border border-line bg-card";
  return (
    <section id="care-due" aria-labelledby="care-due-title" className="mb-5 grid gap-2">
      <h2 id="care-due-title" className="text-[19px]">Care due</h2>
      {failed ? <ErrorState title="Care due can't be read right now" body="Nothing is lost. Try again in a minute." />
        : rows.length === 0 ? <p className="text-muted">No care is written down as due in the next {days} days.</p> : (
          <>
            <ul className={list}>{rows.slice(0, FIRST).map(line)}</ul>
            {rows.length > FIRST && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Show {rows.length - FIRST} more due</summary>
                <ul className={list}>{rows.slice(FIRST).map(line)}</ul>
              </details>
            )}
          </>
        )}
    </section>
  );
}
