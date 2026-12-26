import type { Metadata } from "next";
import Link from "next/link";
import { eventsAt, isAt, type At } from "@/lib/data/event-pages";
import { BackLink } from "@/components/entities/bits";
import { count, day, eventHref, param, usd } from "@/components/results/format";
import { ArenaMost, FollowButton, PlaceBest } from "@features/results-standings/server";
import { ResultsTabs } from "@/components/results/results-tabs";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";

export const metadata: Metadata = { title: "Events" };

const PER_PAGE = 50;
const KIND: Record<At, string> = { producer: "Producer", venue: "Arena", town: "Town" };

// Every event we hold for one producer, arena or town, newest first. Each row opens its full results.
export default async function EventsAtPage({ params, searchParams }: { params: Promise<{ what: string; name: string }>; searchParams: Promise<{ page?: string }> }) {
  const { what, name: raw } = await params;
  const name = param(raw).trim();
  const page = Math.max(0, Number.parseInt((await searchParams).page ?? "0", 10) || 0);
  const frame = (c: React.ReactNode) => <div className="mx-auto grid max-w-[1000px] gap-5"><BackLink href="/results/find">Find results</BackLink>{c}</div>;
  if (!isAt(what) || !name) return frame(<EmptyState icon="flag" title="No events here" body="This link doesn't point to a producer, arena or town." action={{ label: "Find results", href: "/results/find" }} />);
  const r = await eventsAt(what, name, PER_PAGE, page * PER_PAGE);
  if (!r.ok) return frame(<ErrorState title={r.offline ? "Published results aren't connected yet" : "These events didn't load"} body={r.error} />);
  const total = r.data[0]?.total ?? 0;
  const base = `/results/events/${what}/${encodeURIComponent(name)}`;
  return frame(
    <>
      <PageHeader title={name} sub={[KIND[what], total ? `${count(total)} ${total === 1 ? "event" : "events"}` : null].filter(Boolean).join(" · ")} />
      <ResultsTabs current="find" />
      {total > 0 && <FollowButton side={{ kind: what, src: "any", ref: name }} name={name} />}
      {what !== "town" && page === 0 && <PlaceBest at={{ what, name }} />}
      {what === "venue" && page === 0 && <ArenaMost venue={name} />}
      {!r.data.length ? <EmptyState icon="flag" title="No events here yet" body="We don't hold any events under this name." action={{ label: "Find results", href: "/results/find" }} /> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="events-at">
          {r.data.map((e) => (
            <li key={`${e.src}-${e.ref}`}>
              <Link href={eventHref(e.src, e.ref)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold underline long-text">{e.name}</span>
                  <span className="block text-[14.5px] text-muted">{[day(e.start_date), what === "venue" ? null : e.venue, what === "town" ? null : [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-right text-[14.5px] text-muted num">{e.money ? <strong className="block text-ink">{usd(e.money)}</strong> : null}{e.results ? `${count(e.results)} results` : ""}</span>
                <Icon name="chevronRight" size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <nav aria-label="More events" className="flex justify-between">
        {page > 0 ? <Link href={`${base}?page=${page - 1}`} className="inline-flex min-h-12 items-center font-semibold">Newer</Link> : <span />}
        {(page + 1) * PER_PAGE < total ? <Link href={`${base}?page=${page + 1}`} className="inline-flex min-h-12 items-center font-semibold">Older</Link> : <span />}
      </nav>
    </>,
  );
}
