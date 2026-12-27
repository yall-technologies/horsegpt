import Link from "next/link";
import { eventClasses, eventSchedule, eventSponsors, myProducerApp, ruleChoices, signedImage, type EventAccess } from "@/lib/data/producer";
import { localInput, whenIn } from "@/lib/producer-core";
import { Card } from "@core/ui/card";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { EventFields } from "@/components/producer/event-fields";
import { RemoveButton } from "./remove";
import { deleteEventAction, saveEventAction, setEventStatusAction } from "../../../office-actions";
import { addScheduleAction, addSponsorAction } from "../../../office-actions-event";
import { Photo } from "@core/ui";

export async function DetailsSection({ a, tz }: { a: EventAccess; tz: string }) {
  const e = a.event;
  const [prod, sched, spons, classes, flyer, map, choices] = await Promise.all([
    myProducerApp(), eventSchedule(e.id), eventSponsors(e.id), eventClasses(e.id), signedImage(e.flyer_path), signedImage(e.venue_map_path), ruleChoices(),
  ]);
  return (
    <div className="grid gap-6">
      {a.isOwner && <Publish eventId={e.id} status={e.status} isProducer={prod.isProducer} classes={classes.rows.length} />}

      {(flyer || map) && (
        <div className="grid gap-3 md:grid-cols-2">
          {flyer && <figure className="grid gap-1"><Photo src={flyer} alt={`Flyer for ${e.name}`} className="max-h-80 w-full rounded-[12px] border border-line object-contain bg-card" /><figcaption className="text-[14px] text-muted">Flyer</figcaption></figure>}
          {map && <figure className="grid gap-1"><Photo src={map} alt={`Venue map for ${e.name}`} className="max-h-80 w-full rounded-[12px] border border-line object-contain bg-card" /><figcaption className="text-[14px] text-muted">Venue map</figcaption></figure>}
        </div>
      )}

      <section aria-labelledby="det-h" className="grid gap-3">
        <h2 id="det-h">Event details</h2>
        {a.isOwner ? (
          <Card>
            <OfficeForm action={saveEventAction} hidden={{ event: e.id }} submit="Save details" reset={false} label="Event details">
              <EventFields covers={choices.covers} grounds={choices.grounds} d={{
                name: e.name, kind: e.kind, disciplines: e.disciplines.join(", "), starts_on: e.starts_on, ends_on: e.ends_on ?? "", venue: e.venue ?? "",
                city: e.city ?? "", state: e.state ?? "", lat: e.lat?.toString() ?? "", lng: e.lng?.toString() ?? "", timezone: e.timezone ?? tz,
                entries_open_at: localInput(e.entries_open_at, tz), entries_close_at: localInput(e.entries_close_at, tz), payment_link: e.payment_link ?? "",
                contact: e.contact ?? "", about: e.about ?? "", added_money: e.added_money_cents ? String(e.added_money_cents / 100) : "",
                terms: e.terms_cover_publishing, flyer: e.flyer_path, venue_map: e.venue_map_path, address: e.address, enter_how: e.enter_how, entry_terms: e.entry_terms, cover: e.cover, ground: e.ground,
              }} />
            </OfficeForm>
          </Card>
        ) : <p className="text-[15.5px]">Only the event&apos;s owner changes these details.</p>}
      </section>

      <section aria-labelledby="sch-h" className="grid gap-3">
        <h2 id="sch-h">Schedule</h2>
        {sched.state === "error" ? <p role="alert">The schedule can&apos;t be read right now.</p> : !sched.rows.length ? <p className="text-[15.5px] text-muted">No schedule yet. Add exhibitions, classes and breaks so riders can plan.</p> : (
          <ul className="grid gap-2">
            {sched.rows.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
                <span className="num font-semibold">{whenIn(s.starts_at, tz)}</span>
                <span className="min-w-0 flex-1">{s.label}{s.arena ? ` · ${s.arena}` : ""}</span>
                <RemoveButton eventId={e.id} table="event_schedule" id={s.id} what={s.label} />
              </li>
            ))}
          </ul>
        )}
        <Card>
          <OfficeForm action={addScheduleAction} hidden={{ event: e.id }} submit="Add to schedule" variant="secondary" label="Add to schedule">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="When" htmlFor="sc-at"><TextInput id="sc-at" name="starts_at" type="datetime-local" required defaultValue={localInput(`${e.starts_on}T15:00:00Z`, tz)} /></Field>
              <Field label="What" htmlFor="sc-label"><TextInput id="sc-label" name="label" required maxLength={160} placeholder="Exhibitions" /></Field>
              <Field label="Arena (optional)" htmlFor="sc-arena"><TextInput id="sc-arena" name="arena" maxLength={60} /></Field>
            </div>
            {classes.rows.length > 0 && (
              <Field label="Class (optional)" htmlFor="sc-class">
                <Select id="sc-class" name="class" defaultValue=""><option value="">Not a class</option>{classes.rows.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
              </Field>
            )}
          </OfficeForm>
        </Card>
      </section>

      <section aria-labelledby="sp-h" className="grid gap-3">
        <h2 id="sp-h">Sponsors</h2>
        {!spons.rows.length ? <p className="text-[15.5px] text-muted">No sponsors listed yet.</p> : (
          <ul className="grid gap-2">
            {spons.rows.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
                <span className="min-w-0 flex-1"><strong>{s.name}</strong>{s.level ? ` · ${s.level}` : ""}{s.website && <> · <a href={s.website} className="underline" target="_blank" rel="noreferrer">website</a></>}{s.thanks_text ? <span className="block text-[15px] text-muted">{s.thanks_text}</span> : null}</span>
                <RemoveButton eventId={e.id} table="event_sponsors" id={s.id} what={s.name} />
              </li>
            ))}
          </ul>
        )}
        <Card>
          <OfficeForm action={addSponsorAction} hidden={{ event: e.id }} submit="Add sponsor" variant="secondary" label="Add a sponsor">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="Sponsor name" htmlFor="sp-name"><TextInput id="sp-name" name="name" required maxLength={120} /></Field>
              <Field label="Level (optional)" htmlFor="sp-level"><TextInput id="sp-level" name="level" maxLength={40} placeholder="Gold" /></Field>
              <Field label="Website (optional)" htmlFor="sp-site"><TextInput id="sp-site" name="website" type="url" inputMode="url" placeholder="https://" /></Field>
            </div>
            <Field label="Thank-you line (optional)" htmlFor="sp-thanks"><TextInput id="sp-thanks" name="thanks" maxLength={500} /></Field>
          </OfficeForm>
        </Card>
      </section>

      {a.isOwner && e.status === "draft" && (
        <section aria-labelledby="del-h" className="grid gap-2">
          <h2 id="del-h" className="text-[19px]">Delete this draft</h2>
          <p className="text-[15.5px]">Removes the event and everything in it. Only drafts can be deleted.</p>
          <OfficeForm action={deleteEventAction} hidden={{ event: e.id }} submit="Delete draft event" variant="danger" label="Delete draft" />
        </section>
      )}
    </div>
  );
}

function Publish({ eventId, status, isProducer, classes }: { eventId: string; status: string; isProducer: boolean; classes: number }) {
  if (status === "draft") {
    return (
      <Card tone="cream" className="grid gap-2">
        <h2 className="text-[19px]">Publish</h2>
        {!isProducer ? <p className="text-[15.5px]">Publishing needs an approved producer application. <Link href="/producer#apply" className="underline">Apply on the Producer page</Link>; you can keep building meanwhile.</p>
          : <>
            <p className="text-[15.5px]">{classes ? "Members can find the event and enter once it's published." : "Add at least one class first so riders have something to enter."}</p>
            {classes > 0 && <OfficeForm action={setEventStatusAction} hidden={{ event: eventId, to: "published" }} submit="Publish event" label="Publish event" />}
          </>}
      </Card>
    );
  }
  return (
    <Card tone="cream" className="grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
      <p className="text-[15.5px]">{status === "cancelled" ? "This event is marked cancelled." : "Published: members can find it and enter."}</p>
      <div className="flex flex-wrap gap-2">
        {status !== "cancelled" && <OfficeForm action={setEventStatusAction} hidden={{ event: eventId, to: "draft" }} submit="Unpublish" variant="secondary" label="Unpublish" />}
        {status !== "cancelled" && status !== "final" && <OfficeForm action={setEventStatusAction} hidden={{ event: eventId, to: "cancelled" }} submit="Mark cancelled" variant="danger" label="Mark cancelled" />}
      </div>
    </Card>
  );
}
