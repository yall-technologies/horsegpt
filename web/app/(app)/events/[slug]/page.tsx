import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventFileUrl, getEventPage, myHorses, papersFor, type EventPage, type Live, type MyHorse } from "@/lib/data/events";
import { eventPhase } from "@/lib/event-status";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { pickId } from "@features/chat-ai";
import { safeTz, todayIn } from "@/lib/care-dates";
import {
  ARENA_STATUS, canScratch, checkPapers, clock, dateRange, ENTRY_STATUS, EXTRA_LABEL, KIND_LABEL, money, osmLink, PAPER_LABEL, STEP_LABEL, when,
} from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { LiveRefresh } from "@/components/events/live-refresh";
import {
  cancelStallAction, changeEntryAction, deletePlanAction, enterAction, extraAction, planAction, removeExtraAction, rsvpAction, scratchAction, shiftAction,
  stallAction, watchAction,
} from "../actions";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Event" };

const SECTIONS = [["live", "Live"], ["bill", "Show bill"], ["enter", "Enter"], ["owe", "What you owe"], ["stalls", "Stalls and RV"], ["papers", "Health papers"],
  ["plan", "Show-day plan"], ["volunteer", "Volunteer"], ["spectators", "Spectators"]] as const;

export default async function EventDetail({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ follow?: string; class?: string; horse?: string; shift?: string }> }) {
  const { slug } = await params;
  const { follow = "", class: classParam, horse: horseParam, shift: shiftParam } = await searchParams;
  const { page, failed } = await getEventPage(slug);
  if (failed) return <ErrorState title="This event can't be read right now" body="Nothing is lost. Try again in a minute." />;
  if (!page) notFound();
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
  const papers = await papersFor(checkHorses.map((h) => h.id));
  const open = e.status === "published" || e.status === "live";
  const isLive = e.status === "live" || page.live.length > 0;
  const activeEntries = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  const hidden = { slug: e.slug, event: e.id };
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
          {activeEntries.length > 0 && <ButtonLink href={`/events/${e.slug}/gate`} variant="secondary" icon="qr">My gate pass</ButtonLink>}
          {e.status !== "draft" && (
            <EventForm action={watchAction} hidden={{ ...hidden, on: page.watching ? "0" : "1" }} variant={page.watching ? "ghost" : "secondary"} inline
              submit={page.watching ? <><Icon name="check" />Following this show</> : <><Icon name="bell" />Follow this show</>} key={page.watching ? "w1" : "w0"} />
          )}
        </div>
      </header>
      {page.failed && <ErrorState title="Part of this event didn't load" body="Some sections may be empty. Try again in a minute." />}
      <nav aria-label="On this page" className="-mx-1 overflow-x-auto">
        <ul className="flex min-w-max gap-1 px-1">
          {SECTIONS.filter(([k]) => k !== "live" || isLive).map(([k, label]) => (
            <li key={k}><a href={`#${k}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3.5 text-[15px] font-semibold no-underline hover:bg-soft">{label}</a></li>
          ))}
        </ul>
      </nav>

      {isLive && <LiveSection page={page} tz={tz} follow={follow.trim().slice(0, 60)} classById={classById} />}

      {(e.about || e.contact || flyerUrl || e.added_money_cents > 0) && (
        <section aria-labelledby="about-h" className="grid gap-2">
          <h2 id="about-h">About</h2>
          {e.about && <p className="whitespace-pre-line long-text">{e.about}</p>}
          {e.added_money_cents > 0 && <p><strong>{money(e.added_money_cents)}</strong> added money across the event.</p>}
          {e.contact && <p className="text-[15.5px]"><span className="text-muted">Show office: </span>{e.contact}</p>}
          {flyerUrl && <p><a href={flyerUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">See the flyer<span className="sr-only"> (opens in a new tab)</span></a></p>}
        </section>
      )}

      <section id="bill" aria-labelledby="bill-h" className="grid scroll-mt-20 gap-3">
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
                    Entry {money(c.entry_fee_cents)}{c.office_fee_cents > 0 ? ` + ${money(c.office_fee_cents)} office` : ""}
                    {c.added_money_cents > 0 ? ` · ${money(c.added_money_cents)} added` : ""}
                    {c.payback_pct != null ? ` · ${c.payback_pct}% payback` : ""}{c.places_paid ? ` · pays ${c.places_paid} places` : ""}
                    {c.division_count > 1 ? ` · ${c.division_count}D` : ""}{c.go_rounds > 1 ? ` · ${c.go_rounds} rounds` : ""}
                  </p>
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
      </section>

      <EnterSection page={page} horses={horses.rows} tz={tz} open={open} pre={{ classId: preClass, horseId: preHorse, rider: preRider }} />
      <OweSection page={page} />
      <StallSection page={page} horses={horses.rows} open={open} />
      <PapersSection page={page} horses={checkHorses} papers={papers.rows} failed={papers.failed} entered={enteredHorseIds} />
      <PlanSection page={page} tz={tz} horses={horses.rows} />
      <VolunteerSection page={page} tz={tz} preShift={preShift} />
      <SpectatorSection page={page} mapUrl={mapUrl} />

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

function Section({ id, title, sub, children }: { id: string; title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`}>{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}

function LiveSection({ page, tz, follow, classById }: { page: EventPage; tz: string; follow: string; classById: Map<string, EventPage["classes"][number]> }) {
  const e = page.event;
  const f = follow.toLowerCase();
  const hit = (a: string | null, b: string | null) => Boolean(f) && [a, b].some((x) => x?.toLowerCase().includes(f));
  const mine = page.entries.filter((x) => x.draw_position != null && x.status !== "scratched");
  return (
    <Section id="live" title="Live" sub={e.status === "live" ? "Updates every 30 seconds while the show runs." : "Draws and results posted by the show office."}>
      {e.arena_status && (
        <p role="status" className="flex items-center gap-2 rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-4 py-3 font-semibold">
          <Icon name="flag" className="text-teal" />Arena: {ARENA_STATUS[e.arena_status] ?? e.arena_status}{e.arena_note ? `. ${e.arena_note}` : ""}
          {e.arena_status_at && <span className="ml-auto text-[14px] font-normal text-muted">as of {clock(e.arena_status_at, tz)}</span>}
        </p>
      )}
      {page.updates.length > 0 && (
        <ul className="grid gap-1" aria-label="Latest from the office">
          {page.updates.slice(0, 5).map((u) => (
            <li key={u.id} className="text-[15.5px]"><span className="text-muted num">{clock(u.created_at, tz)}</span> · {ARENA_STATUS[u.kind] ?? u.kind}{u.message ? `: ${u.message}` : ""}{u.class_id && classById.get(u.class_id) ? ` (${classById.get(u.class_id)!.name})` : ""}</li>
          ))}
        </ul>
      )}
      {mine.length > 0 && (
        <p className="rounded-[12px] border border-line bg-card px-4 py-3">Your draw: {mine.map((x) => `${classById.get(x.class_id)?.name ?? "Class"} #${x.draw_position}${x.ride_at ? ` (${clock(x.ride_at, tz)})` : ""}`).join(" · ")}</p>
      )}
      <form method="get" role="search" aria-label="Find in the live board" className="flex flex-wrap items-end gap-2">
        <Field label="Follow a rider or horse" htmlFor="follow" className="min-w-0 flex-1"><TextInput id="follow" name="follow" defaultValue={follow} placeholder="Rider or horse name" autoComplete="off" /></Field>
        <button type="submit" className={buttonClass("secondary", "md")}>Follow</button>
      </form>
      {page.live.length === 0 && <p className="rounded-[12px] border border-line bg-card px-4 py-3">No draw posted yet. It shows here as soon as the office draws a class.</p>}
      {page.live.map((l: Live) => {
        const c = classById.get(l.classId);
        const results = (l.board ?? []).filter((b) => b.slot === "result");
        const upNext = (l.board ?? []).filter((b) => b.slot !== "result");
        return (
          <Card key={l.classId} className="grid gap-3">
            <h3 className="long-text">{c?.name ?? "Class"}</h3>
            {upNext.length > 0 && (
              <ul className="grid gap-2 md:grid-cols-3" aria-label="Up now, on deck, in the hole">
                {upNext.map((b) => (
                  <li key={`${b.slot}-${b.draw_position}`} className={`rounded-[12px] border px-3 py-2 ${hit(b.rider_name, b.horse_name) ? "border-gold bg-gold-soft" : "border-line bg-side"}`}>
                    <p className="text-[13.5px] font-semibold uppercase tracking-wide text-muted">{({ up_now: "Up now", on_deck: "On deck", in_the_hole: "In the hole" } as Record<string, string>)[b.slot] ?? b.slot}</p>
                    <p className="font-semibold">#{b.draw_position} {b.rider_name}</p><p className="text-[15px]">{b.horse_name}</p>
                    {hit(b.rider_name, b.horse_name) && <p className="text-[13.5px] font-semibold text-gold-ink">Following</p>}
                  </li>
                ))}
              </ul>
            )}
            {results.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[15.5px]">
                  <caption className="sr-only">Results so far in {c?.name}</caption>
                  <thead><tr className="border-b border-line text-[14px] text-muted"><th scope="col" className="py-2 pr-3">Place</th><th scope="col" className="pr-3">Rider and horse</th><th scope="col" className="pr-3">Time</th><th scope="col">Back of leader</th></tr></thead>
                  <tbody>
                    {results.map((b, i) => (
                      <tr key={i} className={`border-b border-line ${hit(b.rider_name, b.horse_name) ? "bg-gold-soft" : ""}`}>
                        <td className="py-2 pr-3 font-semibold num">{b.place_label ?? "–"}{b.division ? ` (${b.division})` : ""}</td>
                        <td className="pr-3">{b.rider_name} · {b.horse_name}{hit(b.rider_name, b.horse_name) ? <span className="ml-1 text-[13.5px] font-semibold text-gold-ink">Following</span> : null}</td>
                        <td className="pr-3 num">{b.no_time_code ?? b.time_text ?? (b.time_seconds != null ? b.time_seconds.toFixed(3) : "–")}</td>
                        <td className="num">{b.gap_seconds != null && b.gap_seconds > 0 ? `+${b.gap_seconds.toFixed(3)}` : b.gap_seconds === 0 ? "Leader" : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {l.draw.length > 0 && (
              <details open={!results.length && !upNext.length}>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">Order of go ({l.draw.length})</summary>
                <ol className="grid gap-1">
                  {l.draw.map((d) => (
                    <li key={d.draw_position} className={`flex flex-wrap gap-x-3 rounded-[10px] px-3 py-1.5 ${hit(d.rider_name, d.horse_name) ? "bg-gold-soft font-semibold" : ""}`}>
                      {d.drag_before && <span className="basis-full text-[14px] text-muted">Drag</span>}
                      <span className="num">#{d.draw_position}</span><span>{d.rider_name} · {d.horse_name}</span>
                      {d.back_number && <span className="text-muted">Back #{d.back_number}</span>}
                      {d.ride_at && <span className="ml-auto text-muted num">{clock(d.ride_at, tz)}</span>}
                      {hit(d.rider_name, d.horse_name) && <span className="text-[13.5px] text-gold-ink">Following</span>}
                    </li>
                  ))}
                </ol>
              </details>
            )}
          </Card>
        );
      })}
    </Section>
  );
}

function horseLabel(h: MyHorse) { return h.barn_name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.name; }

function EnterSection({ page, horses, tz, open, pre }: { page: EventPage; horses: MyHorse[]; tz: string; open: boolean; pre: { classId: string | null; horseId: string | null; rider: string } }) {
  const e = page.event;
  const classes = page.classes.filter((c) => c.status === "open");
  const closed = e.entries_close_at != null && new Date(e.entries_close_at) < new Date();
  const notYet = e.entries_open_at != null && new Date(e.entries_open_at) > new Date();
  const hidden = { slug: e.slug, event: e.id };
  const classById = new Map(page.classes.map((c) => [c.id, c]));
  return (
    <Section id="enter" title={e.kind === "race" ? "Race entries" : "Enter"} sub="Add as many classes as you like. Each goes to the show office; you can scratch or change it below.">
      {!open ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">{e.status === "draft" ? "This is a draft, so it isn't taking entries." : "This event isn't taking entries."}</p>
        : closed ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">Entries closed {when(e.entries_close_at, tz)}. Call the show office about late entries.</p>
        : notYet ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">Entries open {when(e.entries_open_at, tz)}.</p>
        : classes.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">No classes are open for entries right now.</p>
        : (
          <Card>
            <EventForm action={enterAction} hidden={hidden} submit="Send entry">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Class" htmlFor="en-class">
                  <Select id="en-class" name="class" required defaultValue={pre.classId ?? ""}>
                    <option value="" disabled>Pick a class</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name} · {money(c.entry_fee_cents)}</option>)}
                  </Select>
                </Field>
                {horses.length ? (
                  <>
                    <Field label="Horse" htmlFor="en-horse" hint="Or pick Another horse and type its name.">
                      <Select id="en-horse" name="horse" defaultValue={pre.horseId ?? horses[0]?.id ?? ""}>
                        {horses.map((h) => <option key={h.id} value={h.id}>{horseLabel(h)}</option>)}
                        <option value="">Another horse (type the name)</option>
                      </Select>
                    </Field>
                    <Field label="Another horse's name" htmlFor="en-horse-name" hint="Only if the horse isn't in the list."><TextInput id="en-horse-name" name="horse_name" maxLength={120} autoComplete="off" /></Field>
                  </>
                ) : (
                  <Field label="Horse's name" htmlFor="en-horse-name" hint="You have no horses on HorseGPT yet, so type the name as it should show on the draw.">
                    <TextInput id="en-horse-name" name="horse_name" maxLength={120} autoComplete="off" required />
                  </Field>
                )}
                <Field label="Rider" htmlFor="en-rider" hint="As it should show on the draw."><TextInput id="en-rider" name="rider_name" maxLength={120} autoComplete="name" defaultValue={pre.rider} /></Field>
                <Field label="Start preference" htmlFor="en-pref">
                  <Select id="en-pref" name="start_pref" defaultValue="none">
                    <option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option>
                  </Select>
                </Field>
                <Field label="Note for the office (optional)" htmlFor="en-notes"><TextInput id="en-notes" name="notes" maxLength={500} /></Field>
              </div>
            </EventForm>
          </Card>
        )}
      <div className="grid gap-2">
        <h3>Your entries</h3>
        {page.entries.length === 0 ? <p className="text-[15.5px] text-muted">No entries yet.</p> : (
          <ul className="grid gap-2">
            {page.entries.map((x) => {
              const c = classById.get(x.class_id);
              const myExtras = page.entryExtras.filter((y) => y.entry_id === x.id);
              return (
                <li key={x.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold long-text">{c?.name ?? "Class"} · {x.horse_name ?? "Your horse"}</p>
                      <p className="text-[15px] text-muted">{x.rider_name ? `${x.rider_name} · ` : ""}{money(x.fee_cents)}{x.back_number ? ` · back #${x.back_number}` : ""}{x.draw_position ? ` · draw #${x.draw_position}` : ""}{x.ride_at ? ` · ${when(x.ride_at, tz)}` : ""}</p>
                    </div>
                    <Badge tone={x.status === "scratched" || x.status === "cancelled" ? "danger" : x.status === "pending" ? "warn" : "ok"}>{ENTRY_STATUS[x.status] ?? x.status}</Badge>
                  </div>
                  {myExtras.length > 0 && <p className="text-[15px]">With: {myExtras.map((y) => `${page.extras.find((z) => z.id === y.event_extra_id)?.label ?? "extra"} × ${y.qty}`).join(", ")}</p>}
                  {canScratch(x.status) && (
                    <div className="flex flex-wrap items-start gap-2">
                      <EventForm action={scratchAction} hidden={{ slug: page.event.slug, entry: x.id }} variant="danger" size="sm" inline
                        submit={<>Scratch<span className="sr-only">: {c?.name} with {x.horse_name}</span></>} />
                      <details className="min-w-0 flex-1">
                        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4">Change rider or note<span className="sr-only"> for {c?.name}</span></summary>
                        <EventForm action={changeEntryAction} hidden={{ slug: page.event.slug, entry: x.id }} submit="Save change" variant="secondary" className="mt-2">
                          <div className="grid gap-3 md:grid-cols-3">
                            <Field label="Rider" htmlFor={`cr-${x.id}`}><TextInput id={`cr-${x.id}`} name="rider_name" defaultValue={x.rider_name ?? ""} maxLength={120} /></Field>
                            <Field label="Start preference" htmlFor={`cp-${x.id}`}>
                              <Select id={`cp-${x.id}`} name="start_pref" defaultValue={x.start_pref}>
                                <option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option>
                              </Select>
                            </Field>
                            <Field label="Note" htmlFor={`cn-${x.id}`}><TextInput id={`cn-${x.id}`} name="notes" defaultValue={x.notes ?? ""} maxLength={500} /></Field>
                          </div>
                        </EventForm>
                      </details>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Section>
  );
}

function OweSection({ page }: { page: EventPage }) {
  const e = page.event;
  const t = page.total;
  const addOns = page.extras.filter((x) => x.kind !== "stall" && x.kind !== "rv");
  const active = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  return (
    <Section id="owe" title="What you owe" sub="Entries, extras and stalls you've asked for at this event.">
      <Card className="grid gap-3">
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {[["Entries", t?.entries_cents ?? 0], ["Extras", t?.extras_cents ?? 0], ["Stalls and RV", t?.stalls_cents ?? 0]].map(([k, v]) => (
            <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[19px] font-bold num">{money(v)}</dd></div>
          ))}
          <div className="rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-3 py-2"><dt className="text-[14px]">Total owed</dt><dd className="text-[22px] font-bold num" data-testid="total-owed">{money(t?.total_cents ?? 0)}</dd></div>
        </dl>
        <p className="text-[15.5px]"><strong>HorseGPT doesn&apos;t take card payments.</strong> You pay the organizer directly{e.payment_link ? " on their payment page" : " at the show office"}. The office marks your entries paid.</p>
        {e.payment_link
          ? <a href={e.payment_link} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "md", "justify-self-start")}><Icon name="link" />Pay the organizer<span className="sr-only"> (opens their payment page)</span></a>
          : <p className="text-[15px] text-muted">The organizer hasn&apos;t posted a payment link.{e.contact ? ` Contact: ${e.contact}` : ""}</p>}
      </Card>
      {addOns.length > 0 && e.status !== "draft" && (
        <div className="grid gap-2">
          <h3>Add sidepots and extras</h3>
          <EventForm action={extraAction} hidden={{ slug: e.slug, event: e.id }} submit="Add to my total" variant="secondary">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Extra" htmlFor="ex-extra">
                <Select id="ex-extra" name="extra" defaultValue="">
                  <option value="" disabled>Pick one</option>
                  {addOns.map((x) => <option key={x.id} value={x.id}>{x.label} · {money(x.price_cents)}</option>)}
                </Select>
              </Field>
              <Field label="How many" htmlFor="ex-qty"><TextInput id="ex-qty" name="qty" type="number" min={1} max={50} defaultValue={1} /></Field>
              {active.length > 0 && (
                <Field label="For entry (optional)" htmlFor="ex-entry">
                  <Select id="ex-entry" name="entry" defaultValue="">
                    <option value="">Not tied to an entry</option>
                    {active.map((x) => <option key={x.id} value={x.id}>{page.classes.find((c) => c.id === x.class_id)?.name} · {x.horse_name}</option>)}
                  </Select>
                </Field>
              )}
            </div>
          </EventForm>
          {page.entryExtras.length > 0 && (
            <ul className="grid gap-1">
              {page.entryExtras.map((y) => (
                <li key={y.id} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side px-3 py-1.5">
                  <span>{page.extras.find((z) => z.id === y.event_extra_id)?.label ?? "Extra"} × {y.qty} · {money(y.price_cents * y.qty)}</span>
                  <EventForm action={removeExtraAction} hidden={{ slug: e.slug, id: y.id }} variant="ghost" size="sm" inline className="ml-auto" submit={<>Remove<span className="sr-only"> {page.extras.find((z) => z.id === y.event_extra_id)?.label}</span></>} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Section>
  );
}

function StallSection({ page, horses, open }: { page: EventPage; horses: MyHorse[]; open: boolean }) {
  const e = page.event;
  const offers = page.extras.filter((x) => x.kind === "stall" || x.kind === "rv");
  return (
    <Section id="stalls" title="Stalls and RV" sub="Ask for a stall or RV spot. The office confirms it and assigns the number.">
      {offers.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">This event hasn&apos;t posted stalls or RV spots.</p> : (
        <>
          <ul className="grid gap-1">
            {offers.map((x) => <li key={x.id} className="text-[15.5px]">{x.label}: <strong className="num">{money(x.price_cents)}</strong>{x.per_night ? " a night" : ""}{x.qty_available != null ? ` · ${x.qty_available} in all` : ""}</li>)}
          </ul>
          {open && (
            <Card>
              <EventForm action={stallAction} hidden={{ slug: e.slug, event: e.id }} submit="Ask for it">
                <div className="grid gap-3 md:grid-cols-3">
                  <Field label="What" htmlFor="st-extra">
                    <Select id="st-extra" name="extra" defaultValue={`${need(offers[0], "offers[0]").id}:${need(offers[0], "offers[0]").kind}`}>
                      {offers.map((x) => <option key={x.id} value={`${x.id}:${x.kind}`}>{x.label}</option>)}
                    </Select>
                  </Field>
                  <Field label="Arrive" htmlFor="st-arrive"><TextInput id="st-arrive" name="arrive" type="date" required defaultValue={e.starts_on} /></Field>
                  <Field label="Leave" htmlFor="st-depart"><TextInput id="st-depart" name="depart" type="date" required defaultValue={e.ends_on ?? e.starts_on} /></Field>
                  <Field label="How many" htmlFor="st-qty"><TextInput id="st-qty" name="qty" type="number" min={1} max={20} defaultValue={1} /></Field>
                  {horses.length > 0 && (
                    <Field label="Horse (optional)" htmlFor="st-horse">
                      <Select id="st-horse" name="horse" defaultValue=""><option value="">Not set</option>{horses.map((h) => <option key={h.id} value={h.id}>{horseLabel(h)}</option>)}</Select>
                    </Field>
                  )}
                  <Field label="Note (optional)" htmlFor="st-note"><TextInput id="st-note" name="note" maxLength={500} placeholder="For example: next to Smith barn" /></Field>
                </div>
              </EventForm>
            </Card>
          )}
        </>
      )}
      {page.stalls.length > 0 && (
        <ul className="grid gap-2" aria-label="Your stall and RV bookings">
          {page.stalls.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-card p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{EXTRA_LABEL[b.kind]} × {b.qty}{b.stall_label ? ` · #${b.stall_label}` : ""}</p>
                <p className="text-[15px] text-muted">{dateRange(b.arrive_on, b.depart_on)}</p>
              </div>
              <Badge tone={b.status === "cancelled" ? "danger" : b.status === "requested" ? "warn" : "ok"}>{({ requested: "Asked for", confirmed: "Confirmed", checked_in: "Checked in", cancelled: "Cancelled" } as Record<string, string>)[b.status]}</Badge>
              {b.status === "requested" && <EventForm action={cancelStallAction} hidden={{ slug: e.slug, id: b.id }} variant="ghost" size="sm" inline submit={<>Cancel<span className="sr-only"> {EXTRA_LABEL[b.kind]} booking</span></>} />}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function PapersSection({ page, horses, papers, failed, entered }: {
  page: EventPage; horses: MyHorse[]; papers: { animalId: string; kind: string; occurredOn: string; expiresOn: string | null }[]; failed: boolean; entered: string[];
}) {
  const e = page.event;
  const fmt = (d: string) => dateRange(d, null);
  return (
    <Section id="papers" title="Health papers check" sub={`Coggins and health certificate (CVI) on file, checked against ${dateRange(e.starts_on, e.ends_on)}. Coggins counts for 12 months, a CVI for 30 days, unless the paper says otherwise. The show's own rules win.`}>
      {failed && <ErrorState title="Health records can't be read right now" body="Try again in a minute." />}
      {horses.length === 0 ? <EmptyState icon="horse" title="No horses yet" body="Add your horse, then its Coggins and health certificate, and I'll check them against each show." action={{ label: "Go to my horses", href: "/care" }} /> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {horses.map((h) => {
            const checks = checkPapers(papers.filter((p) => p.animalId === h.id), e.starts_on, e.ends_on);
            return (
              <li key={h.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4" aria-label={`Papers for ${horseLabel(h)}`}>
                <p className="font-semibold">{horseLabel(h)}{entered.includes(h.id) ? <span className="font-normal text-muted"> · entered</span> : null}</p>
                <ul className="grid gap-1.5">
                  {checks.map((c) => (
                    <li key={c.kind} className="flex items-start gap-2">
                      <Icon name={c.state === "valid" ? "check" : "alert"} className={`mt-0.5 shrink-0 ${c.state === "valid" ? "text-ok" : c.state === "missing" ? "text-error" : "text-gold-ink"}`} />
                      <span><strong>{PAPER_LABEL[c.kind]}:</strong>{" "}
                        {c.state === "valid" ? `Good. Tested ${fmt(c.testedOn!)}, good through ${fmt(c.goodThrough!)}.`
                          : c.state === "expires_before" ? `Expires before the show ends (good through ${fmt(c.goodThrough!)}). Book the vet.`
                          : "Missing. None on file."}</span>
                    </li>
                  ))}
                </ul>
                {checks.some((c) => c.state !== "valid") && <Link href={`/care/${h.id}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Add a paper for {h.barn_name || h.name}</Link>}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function PlanSection({ page, tz, horses }: { page: EventPage; tz: string; horses: MyHorse[] }) {
  const e = page.event;
  const active = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  const classById = new Map(page.classes.map((c) => [c.id, c]));
  return (
    <Section id="plan" title="Show-day plan" sub="Work back from your run: when to feed, leave, tack up and warm up. Add it to your phone's calendar.">
      <Card>
        <EventForm action={planAction} hidden={{ slug: e.slug, event: e.id, tz }} submit="Make my plan">
          <div className="grid gap-3 md:grid-cols-3">
            {active.length > 0 && (
              <Field label="For entry" htmlFor="pl-entry" hint="Uses the draw time when the office has posted one.">
                <Select id="pl-entry" name="entry" defaultValue="">
                  <option value="">Not tied to an entry</option>
                  {active.map((x) => {
                    const at = x.ride_at ?? classById.get(x.class_id)?.starts_at ?? "";
                    return <option key={x.id} value={`${x.id}|${at}`}>{classById.get(x.class_id)?.name} · {x.horse_name}{at ? ` · ${when(at, tz)}` : ""}</option>;
                  })}
                </Select>
              </Field>
            )}
            <Field label="Run day" htmlFor="pl-day"><TextInput id="pl-day" name="day" type="date" defaultValue={e.starts_on} /></Field>
            <Field label="Run time" htmlFor="pl-time" hint="Leave empty to use the entry's draw time."><TextInput id="pl-time" name="time" type="time" /></Field>
            {horses.length > 0 && (
              <Field label="Horse" htmlFor="pl-horse"><Select id="pl-horse" name="horse" defaultValue=""><option value="">Not set</option>{horses.map((h) => <option key={h.id} value={h.id}>{horseLabel(h)}</option>)}</Select></Field>
            )}
            <Field label="Haul (minutes)" htmlFor="pl-haul"><TextInput id="pl-haul" name="haul" type="number" min={0} max={900} defaultValue={60} /></Field>
            <Field label="Warm up (minutes)" htmlFor="pl-warm"><TextInput id="pl-warm" name="warmup" type="number" min={0} max={240} defaultValue={30} /></Field>
            <Field label="Tack up (minutes)" htmlFor="pl-tack"><TextInput id="pl-tack" name="tack" type="number" min={0} max={120} defaultValue={20} /></Field>
            <Field label="Feed (hours before)" htmlFor="pl-feed"><TextInput id="pl-feed" name="feed" type="number" min={0} max={24} defaultValue={4} /></Field>
          </div>
        </EventForm>
      </Card>
      {page.plans.map((p) => (
        <Card key={p.id} className="grid gap-2" aria-label={`Plan for ${when(p.run_at, tz)}`}>
          <h3>Plan for your run at {when(p.run_at, tz)}</h3>
          <ol className="grid gap-1">
            {p.steps.map((s) => <li key={s.step} className="flex gap-3"><span className="w-24 shrink-0 font-semibold num">{clock(s.at, tz)}</span><span>{STEP_LABEL[s.step] ?? s.step}</span></li>)}
          </ol>
          <div className="flex flex-wrap items-start gap-2">
            <a href={`/events/plan/${p.id}/ics`} className={buttonClass("secondary", "sm")} download><Icon name="calendar" />Add to my calendar</a>
            <EventForm action={deletePlanAction} hidden={{ slug: e.slug, id: p.id }} variant="ghost" size="sm" inline submit="Delete plan" />
          </div>
        </Card>
      ))}
    </Section>
  );
}

function VolunteerSection({ page, tz, preShift }: { page: EventPage; tz: string; preShift: string | null }) {
  const e = page.event;
  const mine = page.shifts.filter((s) => s.volunteer_id === page.userId);
  const openShifts = page.shifts.filter((s) => s.volunteer_id == null && s.status === "open");
  return (
    <Section id="volunteer" title="Volunteer" sub="Help run the show: pick a shift. You can drop it if plans change.">
      {page.shifts.length === 0 ? <p className="rounded-[12px] border border-line bg-card px-4 py-3">The organizer hasn&apos;t posted volunteer shifts.</p> : (
        <ul className="grid gap-2">
          {[...mine, ...openShifts].map((s) => {
            const isMine = s.volunteer_id === page.userId;
            return (
              <li key={s.id} data-picked={s.id === preShift ? "true" : undefined}
                className={`flex flex-wrap items-center gap-2 rounded-[14px] border p-4 ${s.id === preShift ? "border-gold bg-gold-soft" : "border-line bg-card"}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{s.role}{s.id === preShift && <Badge tone="teal" className="ml-2">Picked in chat</Badge>}{isMine && <Badge tone="ok" className="ml-2">Your shift</Badge>}</p>
                  <p className="text-[15px] text-muted">{when(s.starts_at, tz)} to {clock(s.ends_at, tz)}{s.note ? ` · ${s.note}` : ""}</p>
                </div>
                <EventForm key={isMine ? "m" : "o"} action={shiftAction} hidden={{ slug: e.slug, shift: s.id, do: isMine ? "drop" : "take" }} inline
                  variant={isMine ? "ghost" : "secondary"} size="sm" autoFocusSubmit={s.id === preShift} submit={<>{isMine ? "Drop shift" : "Take shift"}<span className="sr-only">: {s.role}, {when(s.starts_at, tz)}</span></>} />
              </li>
            );
          })}
          {openShifts.length === 0 && mine.length === 0 && <li className="rounded-[12px] border border-line bg-card px-4 py-3">Every shift is taken. Thanks, volunteers!</li>}
        </ul>
      )}
    </Section>
  );
}

function SpectatorSection({ page, mapUrl }: { page: EventPage; mapUrl: string | null }) {
  const e = page.event;
  return (
    <Section id="spectators" title="Spectators" sub="Coming to watch? Let the organizer know how many are in your group.">
      <p className="text-[15.5px]">Tickets aren&apos;t sold in HorseGPT. If the show charges at the gate or online, buy them from the organizer{e.payment_link ? <> on <a href={e.payment_link} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">their page</a></> : ""}{e.contact ? ` (${e.contact})` : ""}.</p>
      {e.status !== "draft" && (
        <Card>
          <EventForm action={rsvpAction} hidden={{ slug: e.slug, event: e.id }} submit="Save" variant="secondary">
            {page.rsvp && <p className="text-[15.5px]">You said: <strong>{({ going: "Going", maybe: "Maybe", not_going: "Not going" } as Record<string, string>)[page.rsvp.status]}</strong>{page.rsvp.guests ? ` with ${page.rsvp.guests} ${page.rsvp.guests === 1 ? "guest" : "guests"}` : ""}.</p>}
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Are you coming?" htmlFor="rs-status">
                <Select id="rs-status" name="status" defaultValue={page.rsvp?.status ?? "going"}>
                  <option value="going">Going</option><option value="maybe">Maybe</option><option value="not_going">Not going</option>
                </Select>
              </Field>
              <Field label="Guests with you" htmlFor="rs-guests"><TextInput id="rs-guests" name="guests" type="number" min={0} max={20} defaultValue={page.rsvp?.guests ?? 0} /></Field>
            </div>
          </EventForm>
        </Card>
      )}
      <div className="grid gap-2">
        <h3>Venue</h3>
        {mapUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={mapUrl} alt={`Venue map for ${e.name}`} className="max-h-[520px] w-full rounded-[14px] border border-line bg-card object-contain" />
          : <p className="text-[15.5px] text-muted">No venue map posted.</p>}
        {e.lat != null && e.lng != null && (
          <a href={osmLink(e.lat, e.lng)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm", "justify-self-start")}><Icon name="pin" />Directions on OpenStreetMap</a>
        )}
      </div>
    </Section>
  );
}
