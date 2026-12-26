import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { noteEmptySearch } from "@core/data/note-empty-search";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { todayIn } from "@/lib/care-dates";
import { myDrafts } from "@/lib/data/events";
import { EVENT_KINDS } from "@/lib/events-core";
import { MAP_MAX, MONTH_CHIPS, VIEWS, YEAR_DIGITS } from "../config/finder";
import { eventDisciplines, findEvents, finderNumbers, listSetting } from "../data/find";
import { homeRows } from "../data/home-rows";
import { covers, monthName, monthOf, monthSpan, plusMonths } from "../domain/days";
import { finderHref, isNarrowed, readFilters, readMonth, readView, type Filters, type Params } from "../domain/filters";
import { ClosingSoon } from "./closing-soon";
import { Drafts } from "./drafts";
import { EventCards, tagOf } from "./event-card";
import { FinderForm } from "./finder-form";
import { MapList } from "./map-list";
import { MonthView } from "./month-view";
import { PastResults } from "./past-results";
import { SaveSearch } from "./save-search";

export const finderMetadata: Metadata = { title: "Events" };
const YEAR = new RegExp(`^\\d{${YEAR_DIGITS}}$`);

/** The event finder: one search, four ways to look at it (list, map, calendar, past results). */
export async function FinderPage({ searchParams }: { searchParams: Promise<Params> }) {
  const p = await searchParams;
  const [tz, disciplines, covers, grounds, groups, n] = await Promise.all([getTz(), eventDisciplines(), listSetting("event_covers"), listSetting("event_grounds"), listSetting("event_groups"), finderNumbers()]);
  const today = todayIn(tz);
  const f = readFilters(p, { disciplines, kinds: EVENT_KINDS, covers, grounds, groups });
  const view = readView(p);
  const year = YEAR.test(String(p.year ?? "")) ? Number(p.year) : null;
  return (
    <>
      <PageHeader title="Events" sub="Find a show, rodeo or race, enter it, and follow it live.">
        <div className="mt-3 flex flex-wrap gap-2">
          <ButtonLink href="/events/mine" icon="ticket" size="sm">My entries</ButtonLink>
          <ButtonLink href="/events/alerts" variant="secondary" icon="bell" size="sm">Saved searches</ButtonLink>
          <ButtonLink href="/events/venues" variant="secondary" icon="pin" size="sm">Arenas</ButtonLink>
          <ButtonLink href="/events/import" variant="secondary" icon="file" size="sm">Add an event from a flyer</ButtonLink>
        </div>
      </PageHeader>
      {p.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-card px-4 py-3">Draft deleted.</p>}
      <Tabs label="Event views" current={view} items={VIEWS.map((v) => ({ key: v.key, label: v.label, href: finderHref(f, { view: v.key === "list" ? undefined : v.key }) }))} />
      <FinderForm f={f} view={view} year={year} disciplines={disciplines} covers={covers} grounds={grounds} groups={groups} milesUsual={n.events_distance_miles} />
      {view === "past" ? <PastResults q={f.q ?? ""} state={f.states?.[0] ?? ""} year={year} />
        : view === "month" ? <Month f={f} month={readMonth(p, today)} day={String(p.day ?? "")} today={today} />
        : view === "map" ? <OnMap f={f} today={today} />
        : <List f={f} today={today} page={Math.max(1, Math.floor(Number(p.page)) || 1)} size={n.events_shown} />}
    </>
  );
}

const Unread = () => <ErrorState title="Events can't be read right now" body="Nothing is lost. Try again in a minute." />;
const ahead = (f: Filters, today: string): Filters => ({ ...f, from: f.from ?? today });

async function OnMap({ f, today }: { f: Filters; today: string }) {
  const r = await findEvents({ ...ahead(f, today), limit: MAP_MAX });
  return r.failed ? <Unread /> : <MapList rows={r.rows} me={f.lat !== undefined && f.lng !== undefined ? { lat: f.lat, lng: f.lng } : null} />;
}

async function Month({ f, month, day, today }: { f: Filters; month: string; day: string; today: string }) {
  const r = await findEvents({ ...f, ...monthSpan(month), limit: MAP_MAX });
  if (r.failed) return <Unread />;
  const picked = monthOf(day) === month ? day : monthOf(today) === month ? today : "";
  const on = r.rows.filter((e) => picked && covers(e, picked));
  return (
    <div className="grid gap-6">
      <MonthView rows={r.rows} month={month} today={today} day={picked} f={f} />
      <div id="day" className="scroll-mt-20">
        {on.length ? <EventCards id="day-h" title={`${on.length} on ${new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(`${picked}T12:00:00Z`))}`} rows={on} now={new Date()} />
          : <p className="text-muted">{picked ? "Nothing that day." : "Tap a day to see its events."}</p>}
      </div>
    </div>
  );
}

function MonthChips({ f, today }: { f: Filters; today: string }) {
  const start = monthOf(today);
  return (
    <nav aria-label="Jump to a month" className="-mx-1 overflow-x-auto">
      <ul className="flex min-w-max gap-2 px-1">
        {Array.from({ length: MONTH_CHIPS }, (_, i) => plusMonths(start, i)).map((m) => {
          const span = monthSpan(m);
          const on = f.from === span.from || (m === start && f.from === today && f.to === span.to);
          return <li key={m}><Link href={finderHref({ ...f, from: m === start ? today : span.from, to: span.to })} aria-current={on ? "true" : undefined}
            className={cx("inline-flex min-h-12 items-center rounded-full border px-4 font-semibold no-underline hover:bg-soft", on ? "border-teal bg-teal-soft" : "border-line bg-card")}>{monthName(m, m.endsWith("-01"))}</Link></li>;
        })}
      </ul>
    </nav>
  );
}

async function List({ f, today, page, size }: { f: Filters; today: string; page: number; size: number }) {
  const narrowed = isNarrowed(f);
  const [r, drafts, home, alertsOn] = await Promise.all([
    findEvents({ ...ahead(f, today), limit: size, skip: (page - 1) * size }), narrowed ? null : myDrafts(), narrowed || page > 1 ? null : homeRows(today), readLiveFlag("event_alerts"),
  ]);
  if (r.failed) return <Unread />;
  if (f.q && Object.keys(f).length === 1 && r.rows.length === 0) await noteEmptySearch("events", f.q);
  const now = new Date();
  const rows = r.rows.filter((e) => e.status !== "cancelled" || narrowed);
  const live = narrowed ? [] : rows.filter((e) => tagOf(e, now) === "live_now");
  const pages = Math.ceil(r.total / size);
  return (
    <div className="grid gap-7">
      <MonthChips f={f} today={today} />
      <ClosingSoon rows={rows} now={now} />
      {narrowed && <SaveSearch f={f} alertsOn={alertsOn} />}
      <EventCards id="live-h" title="Live now" rows={live} now={now} />
      {drafts && <Drafts rows={drafts.rows} />}
      {home?.rows.map((h) => <EventCards key={h.key} id={`${h.key}-h`} title={h.title} sub={h.sub} rows={h.rows} now={now} friends={home.friends} more={h.more} />)}
      {rows.length === 0 ? (narrowed
        ? <EmptyState icon="search" title="No events match" body="Try another word, a wider distance or a different state. Past events are under Past results." action={{ label: "Clear the search", href: "/events" }} />
        : <EmptyState icon="flag" title="No upcoming events yet" body="Events show here as organizers post them. Have a flyer? Add it and I'll read it into a draft event for you." action={{ label: "Add an event from a flyer", href: "/events/import" }} />)
        : <EventCards id="all-h" title={narrowed ? `${r.total} ${r.total === 1 ? "event" : "events"} found` : "Coming up"} rows={rows.filter((e) => !live.includes(e))} now={now} friends={home?.friends} />}
      {pages > 1 && (
        <nav aria-label="More events" className="flex flex-wrap items-center gap-3">
          {page > 1 && <Link href={finderHref(f, { page: String(page - 1) })} className={buttonClass("secondary", "md")}>Earlier dates</Link>}
          <span className="text-muted num">Page {page} of {pages}</span>
          {page < pages && <Link href={finderHref(f, { page: String(page + 1) })} className={buttonClass("secondary", "md")}>Later dates</Link>}
        </nav>
      )}
    </div>
  );
}
