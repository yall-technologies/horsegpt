import Link from "next/link";
import { longDate } from "@/lib/care-dates";
import { callName, type Horse } from "@/lib/data/care";
import { overall, type PaperLine } from "../domain/papers";
import { PaperBadge } from "./paper-lines";

/** Each horse with its next due date and its papers. Opens its health page. */
export function HorseCards({ horses, next, papers }: { horses: Horse[]; next: ReadonlyMap<string, { title: string; dueOn: string }>; papers: ReadonlyMap<string, PaperLine[]> | null }) {
  return (
    <section aria-labelledby="h-horses" className="grid gap-3">
      <h2 id="h-horses">Your horses</h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {horses.map((h) => {
          const due = next.get(h.id);
          return (
            <li key={h.id} className="grid content-start gap-1 rounded-[16px] border border-line bg-card p-4">
              <h3 className="text-[18px] long-text"><Link href={`/care/${h.id}`}>{callName(h)}</Link></h3>
              <p className="text-[15.5px] text-muted long-text">{due ? <>Next: {due.title}, {longDate(due.dueOn)}</> : "Nothing booked"}</p>
              {papers && <p className="flex items-center gap-2 text-[15.5px]">Coggins <PaperBadge state={overall(papers.get(h.id) ?? [])} /></p>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
