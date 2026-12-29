import { type EventPage, type MyHorse } from "@/lib/data/events";
import { clock, osmLink, STEP_LABEL, when, horseLabel } from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { buttonClass } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { deletePlanAction, planAction, rsvpAction, shiftAction } from "../../actions";

import { Photo } from "@core/ui";
import { Section } from "./section";
import { HorseOptions } from "@/components/horses/horse-options";

export function PlanSection({ page, tz, horses }: { page: EventPage; tz: string; horses: MyHorse[] }) {
  const e = page.event;
  const active = page.entries.filter((x) => x.status !== "scratched" && x.status !== "cancelled");
  const classById = new Map(page.classes.map((c) => [c.id, c]));
  return (
    <Section id="plan" title="Show-day plan" sub="Work back from your run: when to feed, leave, tack up and warm up. Add it to your phone's calendar.">
      <Card>
        <EventForm action={planAction} hidden={{ slug: e.slug, event: e.id, tz }} submit="Make my plan">
          <div className="grid items-start gap-3 md:grid-cols-3">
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
              <Field label="Horse" htmlFor="pl-horse"><Select id="pl-horse" name="horse" defaultValue=""><option value="">Not set</option><HorseOptions horses={horses.map((h) => ({ id: h.id, name: horseLabel(h) }))} /></Select></Field>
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

export function VolunteerSection({ page, tz, preShift }: { page: EventPage; tz: string; preShift: string | null }) {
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

export function SpectatorSection({ page, mapUrl, tickets }: { page: EventPage; mapUrl: string | null; tickets: boolean }) {
  const e = page.event;
  return (
    <Section id="spectators" title="Spectators" sub="Coming to watch? Let the organizer know how many are in your group.">
      {tickets ? <p className="text-[15.5px]"><a href={`/event/${e.id}?tab=visit`} className="font-semibold text-teal-dark underline underline-offset-4">Tickets, parking and the visitor map</a></p> : <p className="text-[15.5px]">Tickets aren&apos;t sold in HorseGPT. If the show charges at the gate or online, buy them from the organizer{e.payment_link ? <> on <a href={e.payment_link} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-dark underline underline-offset-4">their page</a></> : ""}{e.contact ? ` (${e.contact})` : ""}.</p>}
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
          ? <Photo src={mapUrl} alt={`Venue map for ${e.name}`} className="max-h-[520px] w-full rounded-[14px] border border-line bg-card object-contain" />
          : <p className="text-[15.5px] text-muted">No venue map posted.</p>}
        {e.lat != null && e.lng != null && (
          <a href={osmLink(e.lat, e.lng)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm", "justify-self-start")}><Icon name="pin" />Directions on OpenStreetMap</a>
        )}
      </div>
    </Section>
  );
}
