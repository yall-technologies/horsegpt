import { Badge } from "@core/ui/badge";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { hire } from "../actions/hire";
import { markOffer } from "../actions/mark-offer";
import { removeCrewRow } from "../actions/remove";
import { OFFER, wordOf } from "../config/limits";
import type { Applicant, Offer } from "../services/rows";
import { OfferForm } from "./applicant-forms";
import { Part } from "./bits";
import { OfferFacts } from "./offer-facts";
import { TapForm } from "./tap-form";

const OPEN = new Set(["draft", "sent", "yes"]);
/** Offers made to one person: write it, send it, read the answer, and put them on the crew. */
export function OffersPart({ a, offers, book }: { a: Applicant; offers: Offer[]; book: string }) {
  const hired = Boolean(a.crew_id), member = Boolean(a.user_id);
  return (
    <Part id="offer" title="Job offer">
      {offers.map((o) => (
        <div key={`${o.id}-${o.status}`} className="grid gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
          <div><Badge tone={o.status === "yes" ? "ok" : "neutral"}>{wordOf(OFFER, o.status)}</Badge></div>
          <OfferFacts o={o} />
          {o.answer_note && <p>They wrote: <span className="long-text" data-no-translate>{o.answer_note}</span></p>}
          <div className="flex flex-wrap items-start gap-3">
            {o.status === "draft" && <TapForm action={markOffer} hidden={{ id: o.id, to: "sent" }} label={member ? "Send the offer" : "I made them this offer"} variant="primary" />}
            {o.status === "sent" && !member && <><TapForm action={markOffer} hidden={{ id: o.id, to: "yes" }} label="They said yes" variant="primary" /><TapForm action={markOffer} hidden={{ id: o.id, to: "no" }} label="They said no" /></>}
            {o.status === "yes" && !hired && <TapForm action={hire} hidden={{ id: a.id, book }} label="Put them on your crew" variant="primary" />}
            {(o.status === "sent" || o.status === "yes") && !hired && <SureForm action={markOffer} hidden={{ id: o.id, to: "taken_back" }} label="Take the offer back" sure="Tap again to take it back" />}
          </div>
          {o.status === "draft" && !member && <p className="text-[15px] text-muted">They have no account here. Tell them yourself, then write down what they said.</p>}
          {o.status === "draft" && <MoreBox title="Change it"><div className="grid gap-4"><OfferForm who={a.id} job={a.for_job} o={o} /><SureForm action={removeCrewRow} hidden={{ id: o.id, what: "offer" }} label="Delete this offer" sure="Tap again to delete it" /></div></MoreBox>}
        </div>
      ))}
      {!hired && !offers.some((o) => OPEN.has(o.status)) && <MoreBox title="Write an offer"><OfferForm who={a.id} job={a.for_job} /></MoreBox>}
    </Part>
  );
}
