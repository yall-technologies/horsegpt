import { OfficeForm } from "@/components/producer/office-form";
import { sponsorsAllowed } from "@/lib/data/services";
import { shortDate } from "@/lib/care-dates";
import { claimOffer } from "../actions/offer-claim";
import { eventOffers } from "../data/sponsor-public";
import { Section, cardClass } from "./section";

/** Public event page: offers this member can claim, with their code shown big. */
export async function EventOffers({ eventId }: { eventId: string }) {
  if (!(await sponsorsAllowed())) return null;
  const { rows } = await eventOffers(eventId);
  if (!rows.length) return null;
  return (
    <Section id="offers" title="Sponsor offers">
      <ul className="grid gap-2">
        {rows.map((o) => (
          <li key={o.id} className={cardClass}>
            <p className="long-text"><strong>{o.title}</strong> · {o.sponsor}</p>
            {o.details && <p className="text-[15.5px] long-text">{o.details}</p>}
            {o.ends_on && <p className="text-[15px] text-muted"><span>Last day:</span> {shortDate(o.ends_on)}</p>}
            {o.my_code ? (
              <div className="grid justify-items-center gap-1 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-4">
                <p className="text-[15px]">{o.my_status === "used" ? "You used this one." : "Show this code to the sponsor."}</p>
                <p data-no-translate className="num text-[34px] font-bold tracking-widest">{o.my_code}</p>
              </div>
            ) : o.can_claim ? (
              <OfficeForm action={claimOffer} hidden={{ offer: o.id }} reset={false} label={`Get the code for ${o.title}`} submit={<>Get my code<span className="sr-only">: {o.title}</span></>} />
            ) : <p className="text-[15.5px]">For riders entered at this event.</p>}
            {o.my_status !== "used" && (
              <OfficeForm action={claimOffer} hidden={{ offer: o.id, hide: "1" }} variant="ghost" size="sm" reset={false} label={`Hide ${o.title}`} submit={<>Hide this<span className="sr-only">: {o.title}</span></>} />
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}
