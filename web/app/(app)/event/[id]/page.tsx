import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { ActForm } from "@/components/events-extra/act-form";
import { SaveButton } from "@/components/events-extra/save-button";
import { StreamCard } from "@/components/events-extra/stream-card";
import { VenueMap } from "@/components/events-extra/venue-map";
import { dollars } from "@/lib/auction";
import { SALE_LABEL, stripeTestReady, streamStatus } from "@/lib/event-media";
import { eventClasses, eventStreams, getEvent, publishedResults, visitBundle, type TicketType } from "@/lib/data/events-extra";
import { getTz } from "@core/config/tz";
import { recordTicketOrder, saleTakesCards, sellerChargePaid } from "@features/plans-billing/server";
import { ticketOrderFromSession, type TicketSession } from "@/lib/event-tickets";
import { supabaseService } from "@core/supabase/service";
import { buyTicketAction } from "../actions";
import { STATUS_WORDS, eventDates, eventPlace, timeIn } from "../_parts";

export const metadata: Metadata = { title: "Event" };

type Tab = "about" | "visit" | "watch";

// One event for members and spectators: About (dates, schedule, results), Visit (tickets, map, parking, food), Watch (video).
export default async function EventPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; paid?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = sp.tab === "visit" || sp.tab === "watch" ? sp.tab : "about";
  const r = await getEvent(id);
  if (r.state === "missing") return <><PageHeader title="Event" /><EmptyState icon="flag" title="Events aren't switched on yet" body="Nothing is lost. Check back soon." action={{ label: "Back to events", href: "/event" }} /></>;
  if (r.state === "error") return <><PageHeader title="Event" /><ErrorState title="This event can't be read right now" body="Check your signal and try again in a minute." /></>;
  if (!r.event) notFound();
  const e = r.event;
  const tz = e.timezone ?? (await getTz());
  const base = `/event/${e.id}`;
  return (
    <>
      <PageHeader title={e.name}
        sub={<>{eventDates(e)}{eventPlace(e) ? ` · ${eventPlace(e)}` : ""}</>}
        action={<div className="flex flex-wrap items-start gap-2">
          {r.canRun && <ButtonLink href={`${base}/manage`} icon="settings" variant="secondary">Manage event</ButtonLink>}
          <SaveButton eventId={e.id} saved={r.saved} name={e.name} />
        </div>}>
        <div className="mt-2 flex flex-wrap gap-2">
          <Badge tone={e.status === "draft" ? "warn" : e.status === "cancelled" ? "danger" : "neutral"}>{STATUS_WORDS[e.status] ?? e.status}</Badge>
          {e.status === "draft" && <span className="text-[15px] text-muted">Only you and your staff see a draft.</span>}
        </div>
      </PageHeader>
      <Tabs label="Event sections" current={tab} items={[
        { key: "about", label: "About", href: base },
        { key: "visit", label: "Visit", href: `${base}?tab=visit` },
        { key: "watch", label: "Watch", href: `${base}?tab=watch` },
      ]} />
      {tab === "about" && <About id={e.id} about={e.about} contact={e.contact} tz={tz} />}
      {tab === "visit" && <Visit id={e.id} name={e.name} mapPath={e.venue_map_path} tz={tz} paid={sp.paid} canRun={r.canRun} />}
      {tab === "watch" && <Watch id={e.id} tz={tz} canRun={r.canRun} />}
    </>
  );
}

async function About({ id, about, contact, tz }: { id: string; about: string | null; contact: string | null; tz: string }) {
  const [res, cls, v] = await Promise.all([publishedResults(id), eventClasses(id), visitBundle(id, null)]);
  const names = new Map(cls.rows.map((c) => [c.id, c.name]));
  const byClass = new Map<string, typeof res.rows>();
  for (const x of res.rows) byClass.set(x.class_id, [...(byClass.get(x.class_id) ?? []), x]);
  return (
    <div className="grid max-w-[900px] gap-6">
      {(about || contact) && (
        <Card className="grid gap-2">
          {about && <p className="whitespace-pre-line long-text">{about}</p>}
          {contact && <p className="text-[15.5px]"><span className="font-semibold">Contact: </span><span className="long-text">{contact}</span></p>}
        </Card>
      )}
      <section aria-labelledby="sch-h" className="grid gap-3">
        <h2 id="sch-h">Schedule</h2>
        {v.schedule.state === "error" ? <ErrorState title="The schedule can't be read right now" />
          : !v.schedule.rows.length ? <p className="text-[15.5px] text-muted">The producer hasn&apos;t posted a schedule yet.</p>
            : <Schedule items={v.schedule.rows} tz={tz} />}
      </section>
      <section aria-labelledby="res-h" className="grid gap-3">
        <h2 id="res-h">Results</h2>
        {res.state === "error" ? <ErrorState title="Results can't be read right now" body="Try again in a minute." />
          : !res.rows.length ? <p className="text-[15.5px] text-muted">No results posted yet.</p>
            : [...byClass.entries()].map(([cid, rows]) => (
              <Card key={cid} pad={false} className="overflow-hidden">
                <h3 className="border-b border-line bg-side px-4 py-3">{names.get(cid) ?? "Class"}</h3>
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Results for ${names.get(cid) ?? "this class"}`}>
                  <table className="w-full min-w-[480px] text-left text-[15px]">
                    <caption className="sr-only">Results for {names.get(cid) ?? "this class"}</caption>
                    <thead><tr>{["Place", "Back", "Rider", "Horse", "Time"].map((h) => <th key={h} scope="col" className="px-4 py-2 font-semibold">{h}</th>)}</tr></thead>
                    <tbody>{rows.map((x, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="px-4 py-2 num font-semibold">{x.place ?? "—"}</td><td className="px-4 py-2 num">{x.back_number ?? ""}</td>
                        <td className="px-4 py-2">{x.rider_name ?? ""}</td><td className="px-4 py-2">{x.horse_name ?? ""}</td><td className="px-4 py-2 num">{x.time_text ?? ""}</td>
                      </tr>))}
                    </tbody>
                  </table>
                </div>
              </Card>
            ))}
      </section>
    </div>
  );
}

function Schedule({ items, tz }: { items: { id: string; starts_at: string; label: string; arena: string | null }[]; tz: string }) {
  return (
    <ol className="grid gap-2">
      {items.map((s) => (
        <li key={s.id} className="grid grid-cols-[minmax(0,10.5rem)_1fr] gap-3 rounded-[12px] border border-line bg-card px-4 py-2.5">
          <span className="num text-[15px] text-muted">{timeIn(s.starts_at, tz)}</span>
          <span className="long-text"><span className="font-semibold">{s.label}</span>{s.arena ? <span className="text-muted"> · {s.arena}</span> : null}</span>
        </li>
      ))}
    </ol>
  );
}

// Back from Stripe: ask Stripe whether the session is paid, then save the order (same upsert as the webhook, so a
// reload or the webhook arriving too changes nothing). The note shows only after the order is saved.
async function paidNote(session: string | undefined, eventId: string): Promise<string | null> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!session || !/^cs_test_[A-Za-z0-9]+$/.test(session) || !stripeTestReady(key)) return null;
  try {
    const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${session}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
    const s = (await res.json()) as TicketSession;
    if (s.metadata?.event_id !== eventId || s.payment_status !== "paid") return null;
    const v = ticketOrderFromSession(s, eventId);
    const svc = supabaseService();
    if (v.ok && svc) {
      await recordTicketOrder(svc, v.order);
      await sellerChargePaid(svc, s);
      return "Test payment received and your ticket is saved in My tickets. Your receipt comes from Stripe (test mode: no real money moved).";
    }
    return "Test payment received. Your receipt comes from Stripe (test mode: no real money moved).";
  } catch (e) {
    console.error("event.paidNote", e instanceof Error ? e.message : e);
    return null;
  }
}

async function Visit({ id, name, mapPath, tz, paid, canRun }: { id: string; name: string; mapPath: string | null; tz: string; paid?: string; canRun: boolean }) {
  const [v, note] = await Promise.all([visitBundle(id, mapPath), paidNote(paid, id)]);
  const info = v.info;
  const infoRows = info ? ([["Parking", info.parking], ["Food", info.food], ["Gates and ticket office", info.gates], ["Getting there", info.getting_there], ["Access and seating help", info.accessibility]] as const).filter(([, x]) => x) : [];
  const nothing = !v.tickets.rows.length && !infoRows.length && !v.mapUrl && !v.pins.rows.length && !v.schedule.rows.length;
  if (v.tickets.state === "missing") return <EmptyState icon="ticket" title="Visitor info isn't switched on yet" body="Nothing is lost. Check back soon." />;
  if (v.tickets.state === "error") return <ErrorState title="Visitor info can't be read right now" body="Check your signal and try again in a minute." />;
  if (nothing) {
    return (
      <EmptyState icon="ticket" title="No visitor info yet" body={canRun ? "Add tickets, parking, food and a map so spectators can plan their day." : "The producer hasn't posted tickets, parking or a map yet. Save the event and check back."}
        action={canRun ? { label: "Add visitor info", href: `/event/${id}/manage?tab=tickets` } : undefined} />
    );
  }
  const stripeOn = stripeTestReady(process.env.STRIPE_SECRET_KEY);
  const byCard = v.tickets.rows.find((t) => t.sale === "stripe"); // one answer for all: they have the same producer
  const cardsOk = stripeOn && byCard ? await saleTakesCards("ticket", byCard.id) : false;
  return (
    <>
    {note && <p role="status" className="mb-5 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 font-semibold">{note} <Link href="/event/tickets" className="underline">See My tickets</Link></p>}
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
      
      <div className="grid content-start gap-6 lg:col-start-1 lg:row-start-1">
        <section aria-labelledby="tix-h" className="grid gap-3">
          <h2 id="tix-h">Tickets</h2>
          {!v.tickets.rows.length ? <p className="text-[15.5px] text-muted">No tickets listed. Ask the producer about entry for spectators.</p> : (
            <ul className="grid gap-3">{v.tickets.rows.map((t) => <li key={t.id}><Ticket t={t} stripeOn={stripeOn} cardsOk={cardsOk} /></li>)}</ul>
          )}
        </section>
      </div>
      <div className="grid content-start gap-6 lg:col-start-1 lg:row-start-2">
        {infoRows.length > 0 && (
          <section aria-labelledby="info-h" className="grid gap-3">
            <h2 id="info-h">Plan your visit</h2>
            <dl className="grid gap-3">
              {infoRows.map(([k, x]) => (
                <div key={k} className="rounded-[14px] border border-line bg-card px-4 py-3">
                  <dt className="font-semibold">{k}</dt><dd className="whitespace-pre-line text-[15.5px] long-text">{x}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        {v.schedule.rows.length > 0 && (
          <section aria-labelledby="vsch-h" className="grid gap-3"><h2 id="vsch-h">Schedule</h2><Schedule items={v.schedule.rows} tz={tz} /></section>
        )}
      </div>
      <section aria-labelledby="map-h" className="grid content-start gap-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="map-h">Venue map</h2>
        <VenueMap url={v.mapUrl} pins={v.pins.rows} alt={`Map of the grounds for ${name}`} />
      </section>
    </div>
    </>
  );
}

function Ticket({ t, stripeOn, cardsOk }: { t: TicketType; stripeOn: boolean; cardsOk: boolean }) {
  return (
    <article className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="long-text">{t.name}</h3>
        <p className="text-[19px] font-bold num">{t.sale === "free" ? "Free" : dollars(t.price_cents)}</p>
      </div>
      {t.note && <p className="text-[15px] text-muted long-text">{t.note}</p>}
      {t.sale === "link" && t.buy_url && (
        <a href={t.buy_url} target="_blank" rel="noopener noreferrer"
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-teal bg-teal px-5 font-semibold text-white no-underline hover:bg-teal-dark hover:text-white md:justify-self-start">
          <Icon name="ticket" />Buy tickets<span className="sr-only">: {t.name} (opens the producer&apos;s ticket site in a new tab)</span>
        </a>
      )}
      {t.sale === "link" && <p className="text-[14px] text-muted">Sold by the producer&apos;s own ticket site, not HorseGPT.</p>}
      {t.sale === "stripe" && stripeOn && !cardsOk && <p className="text-[15px]">The producer can&rsquo;t take cards right now. Buy at the gate, or ask them.</p>}
      {t.sale === "stripe" && (!stripeOn || cardsOk) && (stripeOn ? (
        <ActForm action={buyTicketAction} hidden={{ ticket: t.id }} submit={<>Pay by card<span className="sr-only">: {t.name}</span></>} inline>
          <label className="sr-only" htmlFor={`q-${t.id}`}>How many</label>
          <select id={`q-${t.id}`} name="qty" defaultValue="1" className="input min-h-12 w-24">{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </ActForm>
      ) : <p className="text-[15px]"><Badge>Payments aren&apos;t switched on yet</Badge> Pay at the gate for now.</p>)}
      {(t.sale === "gate" || t.sale === "free") && <p className="text-[15px]">{SALE_LABEL[t.sale]}</p>}
    </article>
  );
}

async function Watch({ id, tz, canRun }: { id: string; tz: string; canRun: boolean }) {
  const s = await eventStreams(id);
  if (s.state === "missing") return <EmptyState icon="video" title="Event video isn't switched on yet" body="Nothing is lost. Check back soon." />;
  if (s.state === "error") return <ErrorState title="Video links can't be read right now" body="Check your signal and try again in a minute." />;
  if (!s.rows.length) {
    return <EmptyState icon="video" title="No video yet" body={canRun ? "Add your live stream or replay links (YouTube, Vimeo, or your streaming provider's page)." : "If the producer streams or posts replays, they show here."}
      action={canRun ? { label: "Add video links", href: `/event/${id}/manage?tab=video` } : { label: "See what's live now", href: "/event/live" }} />;
  }
  const now = new Date();
  const st = (x: (typeof s.rows)[number]) => streamStatus({ kind: x.kind, isLive: x.is_live, startsAt: x.starts_at, endsAt: x.ends_at }, now);
  const groups: [string, typeof s.rows][] = [
    ["Live now", s.rows.filter((x) => st(x) === "live")],
    ["Coming up", s.rows.filter((x) => ["soon", "later"].includes(st(x)))],
    ["Replays", s.rows.filter((x) => st(x) === "replay")],
    ["Ended", s.rows.filter((x) => st(x) === "ended")],
  ];
  return (
    <div className="grid gap-6">
      {groups.filter(([, xs]) => xs.length).map(([h, xs]) => (
        <section key={h} aria-label={h} className="grid gap-3">
          <h2>{h}</h2>
          <ul className="grid gap-4 md:grid-cols-2">{xs.map((x) => <li key={x.id}><StreamCard s={x} now={now} tz={tz} /></li>)}</ul>
        </section>
      ))}
      <p className="text-[15px] text-muted">Video plays from the provider&apos;s site. HorseGPT doesn&apos;t host or record it. <Link href="/event/live">Live now across all events</Link></p>
    </div>
  );
}
