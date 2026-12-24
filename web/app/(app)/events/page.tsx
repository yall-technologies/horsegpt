import { fixedStatusTag } from "@/lib/event-status";
import type { Metadata } from "next";
import Link from "next/link";
import { findEvents, type EventHit as PastHit } from "@/lib/data/results-read";
import { memberSpelling } from "@/lib/data/spelling";
import { withSpelling } from "@/lib/spelling-core";
import { SpellingNote } from "@/components/entities/spelling-note";
import { myDrafts, myEntries, searchEvents, type EventHit, type MyEntry } from "@/lib/data/events";
import { getTz } from "@core/config/tz";
import { isYmd, todayIn } from "@/lib/care-dates";
import { dateRange, isKind, KIND_LABEL, kmToMi, miToKm, money, osmLink, statusWords, ENTRY_STATUS, EVENT_KINDS, when } from "@/lib/events-core";
import { isState, US_STATES } from "@core/config/states";
import { Badge } from "@core/ui/badge";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { Field, Select, TextInput } from "@/components/care/fields";
import { NearMe } from "@/components/events/near-me";

export const metadata: Metadata = { title: "Events" };

type SP = { view?: string; q?: string; state?: string; from?: string; to?: string; kind?: string; lat?: string; lng?: string; r?: string; year?: string; deleted?: string };
const VIEWS = ["upcoming", "map", "past"] as const;
const RADII = [25, 50, 100, 250, 500];

// The event finder: upcoming events from HorseGPT (member and producer events), a map view of the ones with a place,
// and past published results from the results database.
export default async function EventsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const view = (VIEWS as readonly string[]).includes(sp.view ?? "") ? (sp.view as (typeof VIEWS)[number]) : "upcoming";
  const q = (sp.q ?? "").trim().slice(0, 80);
  const state = sp.state && isState(sp.state.toUpperCase()) ? sp.state.toUpperCase() : "";
  const tz = await getTz();
  const today = todayIn(tz);
  const from = isYmd(sp.from) ? sp.from : "";
  const to = isYmd(sp.to) ? sp.to : "";
  const kind = isKind(sp.kind) ? sp.kind : "";
  const lat = Number(sp.lat), lng = Number(sp.lng);
  const near = Number.isFinite(lat) && Number.isFinite(lng) && sp.lat !== "" && sp.lng !== "" && sp.lat != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const radiusMi = RADII.includes(Number(sp.r)) ? Number(sp.r) : 100;
  const year = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : null;
  const keep = (v: string) => {
    const u = new URLSearchParams();
    if (v !== "upcoming") u.set("view", v);
    if (q) u.set("q", q);
    if (state) u.set("state", state);
    return `/events${u.size ? `?${u}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Events" sub="Find a show, rodeo or race, enter it, and follow it live. Past results come from published results.">
        <div className="mt-3"><ButtonLink href="/events/import" variant="secondary" icon="file" size="sm">Add an event from a flyer</ButtonLink></div>
      </PageHeader>
      {sp.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-card px-4 py-3">Draft deleted.</p>}
      <Tabs label="Event views" current={view} items={[
        { key: "upcoming", label: "Upcoming", href: keep("upcoming") },
        { key: "map", label: "Map", href: keep("map") },
        { key: "past", label: "Past results", href: keep("past") },
      ]} />
      <form id="event-search" method="get" role="search" aria-label="Find events" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[2fr_1fr_1fr] md:items-end">
        {view !== "upcoming" && <input type="hidden" name="view" value={view} />}
        <Field label="Event, venue or town" htmlFor="ev-q"><TextInput id="ev-q" name="q" defaultValue={q} placeholder="For example: Winter Series" autoComplete="off" /></Field>
        <Field label="State" htmlFor="ev-state">
          <Select id="ev-state" name="state" defaultValue={state}>
            <option value="">Any state</option>
            {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Select>
        </Field>
        {view === "past" ? (
          <Field label="Year" htmlFor="ev-year"><TextInput id="ev-year" name="year" inputMode="numeric" pattern="\d{4}" defaultValue={year ?? ""} placeholder="Any year" /></Field>
        ) : (
          <Field label="Kind" htmlFor="ev-kind">
            <Select id="ev-kind" name="kind" defaultValue={kind}>
              <option value="">Any kind</option>
              {EVENT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </Select>
          </Field>
        )}
        {view !== "past" && (
          <>
            <Field label="From" htmlFor="ev-from"><TextInput id="ev-from" name="from" type="date" defaultValue={from} /></Field>
            <Field label="To" htmlFor="ev-to"><TextInput id="ev-to" name="to" type="date" defaultValue={to} /></Field>
            <Field label="Within" htmlFor="ev-r">
              <Select id="ev-r" name="r" defaultValue={String(radiusMi)}>
                {RADII.map((m) => <option key={m} value={m}>{m} miles of me</option>)}
              </Select>
            </Field>
            <input type="hidden" name="lat" defaultValue={near ? String(lat) : ""} />
            <input type="hidden" name="lng" defaultValue={near ? String(lng) : ""} />
          </>
        )}
        <div className="flex flex-wrap items-start gap-2 md:col-span-3">
          <button type="submit" className={buttonClass("primary", "md")}><span aria-hidden="true"><Icon name="search" /></span>Find events</button>
          {view !== "past" && <NearMe formId="event-search" on={near} />}
          {(q || state || from || to || kind || near || year) && <Link href={view === "upcoming" ? "/events" : `/events?view=${view}`} className={buttonClass("ghost", "sm")}>Clear</Link>}
        </div>
        {near && <p className="text-[15px] text-muted md:col-span-3">Showing events within {radiusMi} miles of where you are.</p>}
      </form>
      {view === "past"
        ? <Past q={q} state={state} year={year} />
        : <Upcoming view={view} tz={tz} today={today} o={{ q, state, from: from || today, to: to || null, kind, lat: near ? lat : null, lng: near ? lng : null, radiusKm: near ? miToKm(radiusMi) : null }} filtered={Boolean(q || state || from || to || kind || near)} />}
    </>
  );
}

async function Upcoming({ view, tz, today, o, filtered }: {
  view: "upcoming" | "map"; tz: string; today: string; filtered: boolean;
  o: { q: string; state: string; from: string; to: string | null; kind: string; lat: number | null; lng: number | null; radiusKm: number | null };
}) {
  const [{ found, spelling }, entries, drafts] = await Promise.all([
    withSpelling(o.q, (q) => searchEvents({ ...o, q, limit: 120 }), (r) => !r.failed && !r.rows.length, (q) => memberSpelling(q, ["event"])), view === "upcoming" ? myEntries() : Promise.resolve({ rows: [] as MyEntry[], failed: false }),
    view === "upcoming" ? myDrafts() : Promise.resolve({ rows: [], failed: false }),
  ]);
  if (found.failed) return <ErrorState title="Events can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const now = new Date();
  const rows = found.rows.map((e) => ({ ...e, status_tag: fixedStatusTag(e.status_tag, { startsOn: e.starts_on, endsOn: e.ends_on }, now) })).filter((e) => e.status !== "cancelled" || filtered);
  if (view === "map") return <div className="grid gap-3"><SpellingNote typed={o.q} spelling={spelling} /><MapView rows={rows} near={o.lat != null} /></div>;
  const live = rows.filter((e) => e.status_tag === "live_now");
  const closing = rows.filter((e) => /^closes_in_/.test(e.status_tag)).sort((a, b) => (a.entries_close_at ?? "").localeCompare(b.entries_close_at ?? ""));
  const mine = entries.rows.filter((e) => e.starts_on >= today && e.status !== "cancelled");
  const enteredIds = new Set(mine.map((e) => e.event_id));
  return (
    <div className="grid gap-7">
      <SpellingNote typed={o.q} spelling={spelling} />
      {closing.length > 0 && (
        <div role="status" className="flex gap-3 rounded-[16px] border border-gold-line bg-gold-soft px-4 py-3.5">
          <Icon name="bell" className="mt-1 shrink-0 text-gold-ink" />
          <div className="min-w-0">
            <p className="font-semibold">Entries closing soon</p>
            <ul className="mt-1 grid gap-0.5">
              {closing.slice(0, 6).map((e) => (
                <li key={e.id}><Link href={`/events/${e.slug}`} className="font-semibold text-teal-dark underline underline-offset-4">{e.name}</Link>
                  {e.kind === "race" ? " (race)" : ""}: {statusWords(e.status_tag).label.toLowerCase()}{enteredIds.has(e.id) ? " · you're entered" : ""}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {mine.length > 0 && (
        <section aria-labelledby="mine-h" className="grid gap-3">
          <h2 id="mine-h">Your entries</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {mine.slice(0, 8).map((e) => (
              <li key={e.entry_id} className="rounded-[14px] border border-line bg-card p-4">
                <p className="font-semibold long-text">{e.event_name}</p>
                <p className="text-[15px]">{e.class_name} · {e.horse_name ?? "Horse"}</p>
                <p className="text-[15px] text-muted">{ENTRY_STATUS[e.status] ?? e.status}{e.draw_position ? ` · draw #${e.draw_position}` : ""}{e.ride_at ? ` · ${when(e.ride_at, tz)}` : ""} · {money(e.fee_cents)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {live.length > 0 && <EventList id="live-h" title="Live now" rows={live} entered={enteredIds} />}
      {drafts.rows.length > 0 && (
        <section aria-labelledby="drafts-h" className="grid gap-2">
          <h2 id="drafts-h">Your drafts from flyers</h2>
          <p className="text-[15px] text-muted">Only you can see these.</p>
          <ul className="grid gap-2">
            {drafts.rows.map((d) => (
              <li key={d.id}><Link href={`/events/drafts/${d.id}`} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line bg-card px-4 py-2 font-semibold no-underline hover:bg-soft">
                <Icon name="pencil" className="text-teal" />{d.name}<span className="ml-auto text-[14.5px] font-normal text-muted">{dateRange(d.starts_on, null)}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
      {rows.length === 0 ? (
        filtered
          ? <EmptyState icon="search" title="No events match" body="Try another word, a wider distance or a different state. Past events are under Past results." action={{ label: "Clear the search", href: "/events" }} />
          : <EmptyState icon="flag" title="No upcoming events yet" body="Events show here as organizers post them. Have a flyer? Add it and I'll read it into a draft event for you." action={{ label: "Add an event from a flyer", href: "/events/import" }} />
      ) : <EventList id="all-h" title={filtered ? `${rows.length} ${rows.length === 1 ? "event" : "events"} found` : "Coming up"} rows={rows.filter((e) => e.status_tag !== "live_now" || filtered)} entered={enteredIds} />}
    </div>
  );
}

function place(e: { venue: string | null; city: string | null; state: string | null }) {
  return [e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "Place not posted";
}

function EventList({ id, title, rows, entered }: { id: string; title: string; rows: EventHit[]; entered: Set<string> }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id}>{title}</h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {rows.map((e) => {
          const s = statusWords(e.status_tag);
          return (
            <li key={e.id} className="relative grid gap-1.5 rounded-[16px] border border-line bg-card p-4 hover:bg-soft">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={s.tone}>{s.label}</Badge>
                <Badge>{KIND_LABEL[e.kind as keyof typeof KIND_LABEL] ?? e.kind}</Badge>
                {entered.has(e.id) && <Badge tone="ok"><Icon name="check" size={14} />You&apos;re entered</Badge>}
              </div>
              <h3 className="text-[18px] long-text"><Link href={`/events/${e.slug}`} className="no-underline after:absolute after:inset-0">{e.name}</Link></h3>
              <p className="text-[15.5px]">{dateRange(e.starts_on, e.ends_on)}</p>
              <p className="text-[15px] text-muted">{place(e)}{e.distance_km != null ? ` · ${Math.round(kmToMi(e.distance_km))} mi away` : ""}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MapView({ rows, near }: { rows: EventHit[]; near: boolean }) {
  const placed = rows.filter((e) => e.lat != null && e.lng != null);
  const sorted = near ? [...placed].sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0)) : placed;
  return (
    <section aria-labelledby="map-h" className="grid gap-3">
      <h2 id="map-h">Events on the map</h2>
      <p className="text-[15.5px] text-muted">Each event opens on OpenStreetMap.{near ? " Closest first." : " Use Near me to sort by distance."}
        {rows.length > placed.length ? ` ${rows.length - placed.length} more ${rows.length - placed.length === 1 ? "event has" : "events have"} no map spot yet: see Upcoming.` : ""}</p>
      {sorted.length === 0 ? <EmptyState icon="pin" title="No events with a map spot" body="Organizers add the arena's location when they post an event. Check the Upcoming list." action={{ label: "See upcoming events", href: "/events" }} />
        : (
          <ol className="grid gap-2">
            {sorted.map((e, i) => (
              <li key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4 md:grid-cols-[auto_1fr_auto] md:items-center">
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-teal font-bold text-white">{i + 1}</span>
                <div className="min-w-0">
                  <Link href={`/events/${e.slug}`} className="font-semibold text-teal-dark underline underline-offset-4 long-text">{e.name}</Link>
                  <p className="text-[15px] text-muted">{dateRange(e.starts_on, e.ends_on)} · {place(e)}{e.distance_km != null ? ` · ${Math.round(kmToMi(e.distance_km))} mi away` : ""}</p>
                </div>
                <a href={osmLink(e.lat!, e.lng!)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                  <Icon name="pin" />Open map<span className="sr-only"> for {e.name} (opens OpenStreetMap)</span>
                </a>
              </li>
            ))}
          </ol>
        )}
    </section>
  );
}

async function Past({ q, state, year }: { q: string; state: string; year: number | null }) {
  const r = await findEvents({ q, state: state || null, year, limit: 40 });
  if (!r.ok) return <ErrorState title={r.offline ? "Past results aren't connected yet" : "Past results can't be read right now"} body={r.error} />;
  if (!r.data.length) {
    return <EmptyState icon="ribbon" title={q || state || year ? "No past events match" : "Search past events"}
      body={q || state || year ? "Try a shorter name, another year or any state." : "Type an event name above to find published results from shows, rodeos and races."} />;
  }
  return (
    <section aria-labelledby="past-h" className="grid gap-3">
      <h2 id="past-h">Past events with results</h2>
      <ul className="grid gap-2">
        {r.data.map((e: PastHit) => (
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
