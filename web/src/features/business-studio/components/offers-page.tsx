import { getTz } from "@core/config/tz";
import { Fold } from "@core/desk/bits";
import { DeskForm } from "@core/desk/desk-form";
import { Listing } from "@core/desk/listing";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { longDate, todayIn } from "@/lib/care-dates";
import { setOffer } from "../actions/set-offer";
import { pageOffers, type Offer } from "../data/offers";
import { offerState, offerValue } from "../domain/offer";
import { OfferForm } from "./offer-form";
import { StudioFrame, type StudioQuery } from "./studio-frame";

function OfferCard({ o, page, today }: { o: Offer; page: string; today: string }) {
  const state = offerState(o, today), on = state === "Running" || state === "Starts later";
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-[19px] long-text">{o.title}</h2><Badge tone={on ? "ok" : "neutral"}>{state}</Badge></div>
      <p><strong>{offerValue(o)}</strong> with code <strong className="num">{o.code}</strong>. From {longDate(o.starts_on)}{o.ends_on ? ` to ${longDate(o.ends_on)}` : ", no last day"}.{o.followers_only ? " Followers only." : ""}</p>
      <p className="text-muted">Saved by {o.saved}{o.max_uses ? ` of ${o.max_uses}` : ""}, used {o.used}.</p>
      {o.status !== "ended" && (
        <div className="flex flex-wrap items-start gap-2">
          <DeskForm action={setOffer} submit={o.status === "paused" ? "Run it again" : "Pause"} variant="secondary" small hidden={{ offer: o.id, to: o.status === "paused" ? "live" : "paused" }} />
          <DeskForm action={setOffer} submit="End for good" variant="danger" small hidden={{ offer: o.id, to: "ended" }} />
        </div>
      )}
      {o.status !== "ended" && <Fold title="Change it"><OfferForm page={page} offer={o} /></Fold>}
    </Card>
  );
}

export async function OffersPage({ searchParams }: StudioQuery) {
  const query = await searchParams;
  return (
    <StudioFrame query={query} tab="offers" title="Offers" sub="Members save an offer from your page and show you six letters when they pay. No money moves here." needs="offers">
      {async (page) => {
        const [offers, tz] = await Promise.all([pageOffers(page.id), getTz()]), today = todayIn(tz);
        return (
          <>
            <Fold title="New offer" open={offers.state === "ok" && offers.rows.length === 0}><OfferForm page={page.id} /></Fold>
            <Listing state={offers.state} count={offers.rows.length} what="Your offers" icon="ticket" empty="No offers yet" hint="Start one above. It shows on your page the same day.">
              <ul className="grid gap-3">{offers.rows.map((o) => <li key={o.id}><OfferCard o={o} page={page.id} today={today} /></li>)}</ul>
            </Listing>
          </>
        );
      }}
    </StudioFrame>
  );
}
