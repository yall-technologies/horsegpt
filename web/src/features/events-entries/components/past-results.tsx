import Link from "next/link";
import { findEvents as findPast } from "@/lib/data/results-read";
import { dateRange, money } from "@/lib/events-core";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";

const SHOWN = 40;

export async function PastResults({ q, state, year }: { q: string; state: string; year: number | null }) {
  const r = await findPast({ q, state: state || null, year, limit: SHOWN });
  if (!r.ok) return <ErrorState title={r.offline ? "Past results aren't connected yet" : "Past results can't be read right now"} body={r.error} />;
  const asked = Boolean(q || state || year);
  if (!r.data.length) {
    return <EmptyState icon="ribbon" title={asked ? "No past events match" : "Search past events"}
      body={asked ? "Try a shorter name, another year or any state." : "Type an event name above to find published results from shows, rodeos and races."} />;
  }
  return (
    <section aria-labelledby="past-h" className="grid gap-3">
      <h2 id="past-h">Past events with results</h2>
      <ul className="grid gap-2">
        {r.data.map((e) => (
          <li key={`${e.src}-${e.ref}`} className="grid gap-1 rounded-[14px] border border-line bg-card p-4 md:grid-cols-[1fr_auto] md:items-center">
            <div className="min-w-0">
              <Link href={`/results/event/${e.src}/${encodeURIComponent(e.ref)}`} className="font-semibold text-teal-dark underline underline-offset-4 long-text">{e.name}</Link>
              <p className="text-[15px] text-muted">{[dateRange(e.start_date, e.end_date), [e.city, e.state].filter(Boolean).join(", "), e.discipline].filter(Boolean).join(" · ")}</p>
            </div>
            <p className="text-[15px] num">{e.results != null ? `${e.results.toLocaleString("en-US")} results` : ""}{e.money ? ` · ${money(e.money * 100)} paid` : ""}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
