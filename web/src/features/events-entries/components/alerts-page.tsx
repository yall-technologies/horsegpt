import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { EventForm } from "@/components/events/event-form";
import { todayIn } from "@/lib/care-dates";
import { dropSearchAction } from "../actions/drop-search";
import { pauseSearchAction } from "../actions/pause-search";
import { findEvents } from "../data/find";
import { mySearches } from "../data/searches";
import { filterWords, finderHref } from "../domain/filters";
import { kindLabel } from "./event-card";
import { FollowsList } from "./follows-list";

export const alertsMetadata: Metadata = { title: "Saved searches" };

/** A notice links here with ?open=, and that search is shown first and marked. */
export async function AlertsPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const [{ open }, r, on, tz] = await Promise.all([searchParams, mySearches(), readLiveFlag("event_alerts"), getTz()]);
  if (r.failed) return <ErrorState title="Your searches can't be read right now" body="Try again in a minute." />;
  const from = todayIn(tz);
  const rows = [...r.rows].sort((a, b) => Number(b.id === open) - Number(a.id === open));
  const counts = await Promise.all(rows.map(async (s) => (await findEvents({ from, ...s.filters, limit: 1 })).total));
  return (
    <div className="mx-auto grid max-w-[820px] gap-5">
      <PageHeader title="Saved searches" sub={on ? "You get a notice when a new event fits." : "Notices for new events aren't on yet. Your searches are kept and start when they are."} />
      {!rows.length ? <EmptyState icon="bell" title="No saved searches" body="Search for events, then tap Save this search." action={{ label: "Find events", href: "/events" }} /> : (
        <ul className="grid gap-3">
          {rows.map((s, i) => (
            <li key={s.id} className={cx("grid gap-2 rounded-[16px] border bg-card p-4", s.id === open ? "border-teal" : "border-line")}>
              <div className="flex flex-wrap items-center gap-2"><h2 className="text-[18px] long-text">{s.query}</h2>{s.paused && <Badge>Paused</Badge>}{s.weekly && <Badge>Once a week</Badge>}</div>
              <p className="text-[15px] text-muted">{filterWords(s.filters, kindLabel)}</p>
              <div className="flex flex-wrap items-start gap-2">
                <Link href={finderHref(s.filters)} className={buttonClass("primary", "sm")}>See {counts[i]} {counts[i] === 1 ? "event" : "events"}<span className="sr-only"> for {s.query}</span></Link>
                <EventForm key={String(s.paused)} action={pauseSearchAction} hidden={{ id: s.id, paused: s.paused ? "0" : "1" }} inline size="sm" variant="secondary" submit={<>{s.paused ? "Turn on" : "Pause"}<span className="sr-only">: {s.query}</span></>} />
                <EventForm action={dropSearchAction} hidden={{ id: s.id }} inline size="sm" variant="ghost" submit={<>Delete<span className="sr-only">: {s.query}</span></>} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <FollowsList />
    </div>
  );
}
