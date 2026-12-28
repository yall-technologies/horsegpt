import { longDate } from "@/lib/care-dates";
import { offerWords } from "../../domain/offer-words";
import type { PublicOffer } from "../../domain/public-site";
import { Section } from "./section";

export const OffersPart = ({ offers }: { offers: PublicOffer[] | null }) => !offers?.length ? null : (
  <Section id="offers" title="Offers">
    <ul className="grid gap-3">
      {offers.map((o, i) => (
        <li key={i} className="grid gap-1 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <p className="text-[20px] font-bold long-text">{offerWords(o)}: {o.title}</p>
          {o.details && <p className="whitespace-pre-wrap long-text">{o.details}</p>}
          {o.ends_on && <p className="text-[14.5px]">Until {longDate(o.ends_on)}</p>}
        </li>
      ))}
    </ul>
  </Section>
);
