import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventFileUrl, getEventPage, myHorses, papersFor } from "@/lib/data/events";
import { eventPhase } from "@/lib/event-status";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { pickId } from "@features/chat-ai";
import { PostsAbout } from "@features/social-feed/server";
import { safeTz, todayIn } from "@/lib/care-dates";
import { canScratch, dateRange, KIND_LABEL, money, when } from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { DynamicFields } from "@core/ui/dynamic-fields";
import { Icon } from "@core/ui/icons";
import { EventForm } from "@/components/events/event-form";
import { LiveRefresh } from "@/components/events/live-refresh";
import { HaulContact } from "@/components/travel/haul-forms";
import { CalendarButtons, confirmPayment, EventPeople, EventTop, EventWeather, eventBits, FollowPlace, movedTo, RunClips, SaveButton } from "@features/events-entries/server";
import { ageWords } from "@features/events-entries";
import { siteUrl } from "@core/email/send";
import { watchAction } from "../actions";

import { EnterSection } from "./_parts/enter";
import { LiveSection } from "./_parts/live";
import { OweSection } from "./_parts/owe";
import { PapersSection } from "./_parts/papers";
import { PlanSection, SpectatorSection, VolunteerSection } from "./_parts/plan";
import { StallSection } from "./_parts/stalls";
export const metadata: Metadata = { title: "Event" };

const SECTIONS = [["live", "Live"], ["bill", "Show bill"], ["enter", "Enter"], ["owe", "What you owe"], ["stalls", "Stalls and RV"], ["papers", "Health papers"],
  ["plan", "Show-day plan"], ["volunteer", "Volunteer"], ["spectators", "Spectators"], ["going", "Who's going"], ["rides", "Rides"], ["questions", "Questions"], ["fix", "Fix it"], ["posts", "Posts"]] as const;

export default async function EventDetail({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ follow?: string; class?: string; horse?: string; shift?: string; paid?: string; before?: string }> }) {
  const { slug } = await params;
  const { follow = "", class: classParam, horse: horseParam, shift: shiftParam, paid, before } = await searchParams;
  const { page, failed } = await getEventPage(slug);
  if (failed) return <ErrorState title="This event can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!page) {
    const kept = await movedTo(slug); // two listings of one event were put together: open the one that was kept
    if (kept && kept !== slug) redirect(`/events/${kept}`);
    notFound();
  }
  const e = page.event;
  const tz = safeTz(e.timezone ?? (await getTz()));
  const [horses, flyerUrl, mapUrl] = await Promise.all([myHorses(), eventFileUrl(e.flyer_path), eventFileUrl(e.venue_map_path)]);
  // A link from chat can arrive with the entry form filled in: only ids that really are an open class here and a horse of the member's count.
  const preClass = pickId(classParam, page.classes.filter((c) => c.status === "open").map((c) => c.id));
  const preHorse = pickId(horseParam, horses.rows.map((h) => h.id));
  // The rider name always comes from the stored profile (design row #170), not only on links from chat.
  const me = await getMe();
  const preRider = me ? `${me.firstName} ${me.lastName}`.trim() : "";
  const preShift = pickId(shiftParam, page.shifts.filter((s) => s.volunteer_id == null && s.status === "open").map((s) => s.id));
  const enteredHorseIds = [...new Set(page.entries.filter((x) => x.animal_id && canScratch(x.status) || x.status === "checked_in").map((x) => x.animal_id!).filter(Boolean))];
  const checkHorses = horses.rows.filter((h) => enteredHorseIds.includes(h.id)).concat(horses.rows.filter((h) => !enteredHorseIds.includes(h.id))).slice(0, 8);
  const justPaid = await confirmPayment(paid, e.id, page.userId);
  const [papers, today] = [await papersFor(horses.rows.map((h) => h.id)), todayIn(tz)];
  const bits = await eventBits(e, page.classes, horses.rows, papers.rows, today);
  const outsideOnly = bits.more.facts?.source_key != null && page.classes.length === 0;
  const skip = new Set(outsideOnly ? ["bill", "enter", "owe", "stalls", "volunteer"] : []);
  if (!bits.more.on.questions) skip.add("questions");
  if (!bits.more.on.edits) skip.add("fix");
  const open = e.status === "published" || e.status === "live";
  const isLive = e.status === "live" || page.live.length > 0;
  const activeEntries = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  const hidden = { slug: e.slug, event: e.id };
  const going = page.rsvp?.status === "going" || activeEntries.length > 0;
  const classById = new Map(page.classes.map((c) => [c.id, c]));

  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      {e.status === "live" && eventPhase({ startsOn: e.starts_on, endsOn: e.ends_on }) === "live" && <LiveRefresh />}
      <nav aria-label="Breadcrumb" className="text-[15px]"><Link href="/events" className="font-semibold text-teal-dark underline underline-offset-4">Events</Link> <span aria-hidden="true">/</span> <span>{e.name}</span></nav>
      {e.status === "draft" && (
        <Card tone="cream" className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1"><strong>Draft.</strong> Only you can see this event. Fix what the flyer reading got wrong, then save it.</p>
          {page.mine && <ButtonLink href={`/events/drafts/${e.id}`} variant="primary" size="sm" icon="pencil">Edit draft</ButtonLink>}
        </Card>
      )}
      <header className="grid gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Badge>{KIND_LABEL[e.kind as keyof typeof KIND_LABEL] ?? e.kind}</Badge>
          {e.status === "live" && eventPhase({ startsOn: e.starts_on, endsOn: e.ends_on }) === "live" && <Badge tone="teal">Live now</Badge>}
          {e.status === "live" && eventPhase({ startsOn: e.starts_on, endsOn: e.ends_on }) === "upcoming" && <Badge>Coming up</Badge>}
          {e.status === "cancelled" && <Badge tone="danger">Cancelled</Badge>}
          {(e.status === "results_in" || e.status === "final") && <Badge tone="ok">{e.status === "final" ? "Final results" : "Results in"}</Badge>}
          {activeEntries.length > 0 && <Badge tone="ok"><Icon name="check" size={14} />You&apos;re entered</Badge>}
        </div>
        <h1 className="long-text">{e.name}</h1>
        <p className="text-[17px]">{dateRange(e.starts_on, e.ends_on)}</p>
        <p className="text-[15.5px] text-muted">{[e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "Place not posted yet"}</p>
        {e.entries_close_at && <p className="text-[15.5px]"><Icon name="clock" size={16} className="mr-1 inline text-teal" />Entries close {when(e.entries_close_at, tz)}</p>}
        <div className="mt-1 flex flex-wrap items-start gap-2">
          {open && page.classes.some((c) => c.status === "open") && <a href="#enter" className={buttonClass("primary", "md")}>Enter this event</a>}
          {e.status !== "draft" && <SaveButton eventId={e.id} slug={e.slug} name={e.name} saved={bits.more.saved} wide />}
          {e.status !== "draft" && <CalendarButtons slug={e.slug} e={{ id: e.id, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, place: [e.venue, e.city, e.state].filter(Boolean).join(", ") || null, url: `${await siteUrl()}/events/${e.slug}` }} />}
          {activeEntries.length > 0 && <ButtonLink href={`/events/${e.slug}/packet`} variant="secondary" icon="doc">Show-day packet</ButtonLink>}
          {activeEntries.length > 0 && <ButtonLink href={`/events/${e.slug}/gate`} variant="secondary" icon="qr">My gate pass</ButtonLink>}
          {e.status !== "draft" && (
            <EventForm action={watchAction} hidden={{ ...hidden, on: page.watching ? "0" : "1" }} variant={page.watching ? "ghost" : "secondary"} inline
              submit={page.watching ? <><Icon name="check" />Following this show</> : <><Icon name="bell" />Follow this show</>} key={page.watching ? "w1" : "w0"} />
          )}
        </div>
        {e.status !== "draft" && <FollowPlace event={e} arena={bits.more.facts?.venue_id != null} />}
      </header>
      {page.failed && <ErrorState title="Part of this event didn't load" body="Some sections may be empty. Try again in a minute." />}
      <nav aria-label="On this page" className="-mx-1 overflow-x-auto">
        <ul className="flex min-w-max gap-1 px-1">
          {SECTIONS.filter(([k]) => !skip.has(k) && (k !== "live" || isLive)).map(([k, label]) => (
            <li key={k}><a href={`#${k}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3.5 text-[15px] font-semibold no-underline hover:bg-soft">{label}</a></li>
          ))}
        </ul>
      </nav>

      {isLive && <LiveSection page={page} tz={tz} follow={follow.trim().slice(0, 60)} classById={classById} run={{ seconds: bits.more.numbers.event_run_seconds, soon: bits.more.numbers.event_up_next_riders }} />}
      <EventTop e={e} bits={bits} entered={activeEntries.length > 0} />

      {(e.about || e.contact || flyerUrl || e.added_money_cents > 0) && (
        <section aria-labelledby="about-h" className="grid gap-2">
          <h2 id="about-h">About</h2>
          {e.about && <p className="whitespace-pre-line long-text">{e.about}</p>}
          {e.added_money_cents > 0 && <p><strong>{money(e.added_money_cents)}</strong> added money across the event.</p>}
          {e.contact && <p className="text-[15.5px]"><span className="text-muted">Show office: </span>{e.contact}</p>}
          {flyerUrl && <p><a href={flyerUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">See the flyer<span className="sr-only"> (opens in a new tab)</span></a></p>}
        </section>
      )}

      <DynamicFields entityType="event_show" entityUuid={e.id} />

      <EventWeather e={e} today={today} />

      {!outsideOnly && <section id="bill" aria-labelledby="bill-h" className="grid scroll-mt-20 gap-3">
        <h2 id="bill-h">Show bill and class schedule</h2>
        {page.classes.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">The organizer hasn&apos;t posted classes yet.</p> : (
          <ul className="grid gap-2">
            {page.classes.map((c) => {
              const divs = page.divisions.filter((d) => d.class_id === c.id);
              return (
                <li key={c.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <h3 className="text-[17px] long-text">{c.name}</h3>
                    {c.status !== "open" && <Badge>{({ closed: "Entries closed", drawn: "Drawn", running: "Running now", results_in: "Results in", final: "Final" } as Record<string, string>)[c.status] ?? c.status}</Badge>}
                  </div>
                  <p className="text-[15.5px] num">
                    Entry {money(c.entry_fee_cents)}{c.office_fee_cents > 0 ? ` (includes ${money(c.office_fee_cents)} office charge)` : ""}
                    {c.added_money_cents > 0 ? ` · ${money(c.added_money_cents)} added` : ""}
                    {c.payback_pct != null ? ` · ${c.payback_pct}% payback` : ""}{c.places_paid ? ` · pays ${c.places_paid} places` : ""}
                    {c.division_count > 1 ? ` · ${c.division_count}D` : ""}{c.go_rounds > 1 ? ` · ${c.go_rounds} rounds` : ""}
                  </p>
                  <ClassRules rules={bits.more.rules.get(c.id)} spots={bits.more.spots.get(c.id)?.spots_left} />
                  {c.starts_at && <p className="text-[15px] text-muted">Starts {when(c.starts_at, tz)}</p>}
                  {divs.some((d) => d.purse_cents != null) && (
                    <p className="text-[15px] text-muted">Purse: {divs.map((d) => `${d.division} ${d.purse_cents != null ? money(d.purse_cents) : "not set"}`).join(" · ")}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {page.schedule.length > 0 && (
          <div className="grid gap-2">
            <h3>Schedule</h3>
            <ol className="grid gap-1">
              {page.schedule.map((s) => (
                <li key={s.id} className="flex flex-wrap gap-x-3 rounded-[12px] bg-side px-3 py-2"><span className="font-semibold num">{when(s.starts_at, tz)}</span><span>{s.label}{s.arena ? ` · ${s.arena}` : ""}</span></li>
              ))}
            </ol>
          </div>
        )}
      </section>}

      {!outsideOnly && <EnterSection page={page} bits={bits} tz={tz} open={open} pre={{ classId: preClass, horseId: preHorse, rider: preRider }} />}
      {!outsideOnly && <OweSection page={page} card={{ owed: bits.more.owed, partsMax: bits.more.numbers.event_pay_parts_max, justPaid, canPay: bits.canPay, fee: bits.fee }} />}
      {!outsideOnly && <StallSection page={page} horses={horses.rows} open={open} people={bits.people} />}
      <RunClips eventId={e.id} />
      <PapersSection page={page} horses={checkHorses} papers={papers.rows} failed={papers.failed} entered={enteredHorseIds} />
      <PlanSection page={page} tz={tz} horses={horses.rows} />
      {!outsideOnly && <VolunteerSection page={page} tz={tz} preShift={preShift} />}
      <SpectatorSection page={page} mapUrl={mapUrl} tickets={bits.more.tickets} />
      <EventPeople e={e} bits={bits} tz={tz} going={going} rideContact={(ride) => <HaulContact {...ride} />} />

      <PostsAbout id={e.id} name={e.name} base={`/events/${e.slug}`} q={{ before }} write={e.status === "draft" ? undefined : "event"} />

      {page.sponsors.length > 0 && (
        <section aria-labelledby="sp-h" className="grid gap-2">
          <h2 id="sp-h">Sponsors</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {page.sponsors.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-line bg-card px-4 py-3">
                {s.website ? <a href={s.website} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">{s.name}</a> : <span className="font-semibold">{s.name}</span>}
                {s.level && <span className="text-muted"> · {s.level}</span>}
                {s.thanks_text && <p className="text-[15px]">{s.thanks_text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ClassRules({ rules, spots }: { rules?: { min_age: number | null; max_age: number | null; needs_membership: string | null; entry_limit: number | null; words: string[] }; spots?: number }) {
  const words = rules ? [ageWords({ minAge: rules.min_age, maxAge: rules.max_age }), ...rules.words, rules.needs_membership && `Needs ${rules.needs_membership}`,
    rules.entry_limit != null && `${rules.entry_limit} ${rules.entry_limit === 1 ? "entry" : "entries"} at most${spots != null ? `, ${spots > 0 ? `${spots} left` : "full"}` : ""}`].filter(Boolean) : [];
  return words.length ? <p className="text-[15px]">{words.join(" · ")}</p> : null;
}
