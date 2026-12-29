import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { shortDate } from "@/lib/care-dates";
import { Badge } from "@core/ui/badge";
import { setOfferActive } from "../actions/offer-active";
import { saveOffer } from "../actions/offer-save";
import type { OfficeOffer, OfficeSponsor } from "../data/sponsor-office";
import { Section, cardClass, summaryClass } from "./section";

export function OfferOffice({ eventId, offers, failed, sponsors }: { eventId: string; offers: OfficeOffer[]; failed: boolean; sponsors: OfficeSponsor[] }) {
  const sponsorName = new Map(sponsors.map((s) => [s.id, s.name]));
  return (
    <Section id="sponsor-offers" title="Offers for riders" sub="Something a sponsor gives at the show. A rider gets a code to show.">
      {failed ? <p role="alert">Offers can&apos;t be read right now.</p> : !offers.length ? <p className="text-muted">No offers yet.</p> : (
        <ul className="grid gap-2">
          {offers.map((o) => (
            <li key={o.id} className={cardClass}>
              <p className="flex flex-wrap items-center gap-2 long-text"><strong>{o.title}</strong><Badge tone={o.active ? "ok" : "neutral"}>{o.active ? "On" : "Off"}</Badge></p>
              <p className="text-[15.5px]">{sponsorName.get(o.sponsor_id)} · <span>{o.for_whom === "everyone" ? "For everyone" : "For riders entered"}</span></p>
              {o.ends_on && <p className="text-[15.5px]"><span>Last day:</span> {shortDate(o.ends_on)}</p>}
              <OfficeForm action={setOfferActive} hidden={{ event: eventId, id: o.id, active: o.active ? "0" : "1" }} variant="secondary" size="sm" reset={false} label={`${o.active ? "Turn off" : "Turn on"} ${o.title}`}
                submit={<>{o.active ? "Turn off" : "Turn on"}<span className="sr-only">: {o.title}</span></>} />
            </li>
          ))}
        </ul>
      )}
      {!sponsors.length ? <p className="text-muted">Add a sponsor first. Then you can add their offer.</p> : (
        <details className={cardClass}>
          <summary className={summaryClass}>Add an offer</summary>
          <OfficeForm action={saveOffer} hidden={{ event: eventId }} submit="Add offer" label="Add an offer">
            <Field label="Sponsor" htmlFor="of-sp"><Select id="of-sp" name="sponsor">{sponsors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
            <Field label="The offer" htmlFor="of-title"><TextInput id="of-title" name="title" required maxLength={120} placeholder="Free coffee" /></Field>
            <Field label="Details (optional)" htmlFor="of-details"><TextArea id="of-details" name="details" maxLength={500} /></Field>
            <Field label="Who can get it" htmlFor="of-who"><Select id="of-who" name="for_whom" defaultValue="entered"><option value="entered">Riders entered here</option><option value="everyone">Everyone</option></Select></Field>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="How many can claim it (optional)" htmlFor="of-max"><TextInput id="of-max" name="max_claims" inputMode="numeric" /></Field>
              <Field label="Last day (optional)" htmlFor="of-end"><TextInput id="of-end" name="ends_on" type="date" /></Field>
            </div>
          </OfficeForm>
        </details>
      )}
    </Section>
  );
}
