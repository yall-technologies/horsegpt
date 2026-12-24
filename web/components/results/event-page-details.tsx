import Link from "next/link";
import type { EventPage } from "@/lib/data/event-pages";
import { atHref, day } from "./format";

// What the event's own page says, beside the results: who puts it on, where, the entry details and the ground rules.
export function EventPageDetails({ page, town }: { page: EventPage; town: string | null }) {
  const links: [string, "producer" | "venue" | "town", string | null][] = [
    ["Producer", "producer", page.producer], ["Stock contractor", "producer", page.stock_contractor], ["Arena", "venue", page.venue], ["Town", "town", town],
  ];
  const shown = links.filter((x): x is [string, "producer" | "venue" | "town", string] => !!x[2]);
  if (!shown.length && !page.address && !page.details.length && !page.files.length) return null;
  return (
    <section aria-labelledby="ev-page" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5" data-testid="event-page">
      <h2 id="ev-page" className="text-[19px]">Event details</h2>
      <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {shown.map(([label, what, name]) => (
          <div key={label}>
            <dt className="text-[14px] text-muted">{label}</dt>
            <dd><Link href={atHref(what, name)} className="inline-flex min-h-11 items-center font-semibold underline long-text">{name}</Link></dd>
          </div>
        ))}
        {page.address && <div><dt className="text-[14px] text-muted">Address</dt><dd className="py-2 long-text">{page.address}</dd></div>}
      </dl>
      {page.details.length > 0 && (
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Entry details and instructions</summary>
          <dl className="grid gap-2 text-[15.5px]">
            {page.details.map(([k, v], i) => (
              <div key={i} className="grid gap-x-3 sm:grid-cols-[180px_1fr]"><dt className="text-muted">{k}</dt><dd className="whitespace-pre-line long-text">{v}</dd></div>
            ))}
          </dl>
        </details>
      )}
      {page.files.length > 0 && (
        <ul className="grid gap-1">
          {page.files.map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline long-text">{f.name}<span className="sr-only"> (opens a new tab)</span></a></li>)}
        </ul>
      )}
      {page.pulled_at && <p className="text-[14px] text-muted">As published by the event&apos;s association, read {day(page.pulled_at)}.</p>}
    </section>
  );
}
