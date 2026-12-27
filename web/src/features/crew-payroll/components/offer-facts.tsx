import { longDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { HIRED_AS, PER, wordOf } from "../config/limits";
import type { MyOffer } from "../services/load-mine";

/** What an offer says. The same for the one who hires and the one who is asked. */
export function OfferFacts({ o }: { o: Omit<MyOffer, "id" | "place" | "status"> }) {
  return (
    <div className="grid gap-1">
      <h3><span className="long-text" data-no-translate>{o.title}</span></h3>
      <p className="text-[17px] font-semibold">{dollars(o.rate_cents)} {wordOf(PER, o.pay_by)}</p>
      <p className="text-[15px] text-muted">{facts(wordOf(HIRED_AS, o.worker_type), o.hours_week !== null && `${Number(o.hours_week)} hours a week`, o.starts_on && `starts ${longDate(o.starts_on)}`, o.housing && "housing comes with it")}</p>
      {o.terms && <p className="long-text whitespace-pre-line" data-no-translate>{o.terms}</p>}
    </div>
  );
}
