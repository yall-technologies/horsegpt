import { eventClasses } from "@/lib/data/producer";
import { liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { officeAsks, officeOffers, officeSpots, officeSponsors, sponsorCounts } from "../data/sponsor-office";
import { listItems } from "../domain/sponsor-rules";
import { OfferCodeCheck } from "./offer-code-check";
import { OfferOffice } from "./offer-office";
import { Line } from "./section";
import { SponsorAsks } from "./sponsor-asks";
import { SponsorCounts } from "./sponsor-counts";
import { SponsorList } from "./sponsor-list";
import { SponsorSpots } from "./sponsor-spots";

/** The office's Sponsors tab. */
export async function SponsorsTab({ eventId }: { eventId: string }) {
  const [board, offersOn] = await Promise.all([readLiveFlag("producer_sponsor_board"), readLiveFlag("producer_sponsor_offers")]);
  const [sponsors, classes, spots, asks, offers, counts, kinds] = await Promise.all([
    officeSponsors(eventId), eventClasses(eventId), officeSpots(eventId), officeAsks(eventId), officeOffers(eventId), sponsorCounts(eventId), liveText("producer_slot_kinds"),
  ]);
  return (
    <div className="grid gap-8">
      <Line>No money moves in the app. You collect it yourself.</Line>
      <SponsorList eventId={eventId} sponsors={sponsors.rows} failed={sponsors.failed} classes={classes.rows} />
      {board && <SponsorSpots eventId={eventId} spots={spots.rows} failed={spots.failed} kinds={listItems(kinds)} classes={classes.rows} />}
      {board && <SponsorAsks eventId={eventId} asks={asks.rows} failed={asks.failed} spots={spots.rows} />}
      {offersOn && <OfferOffice eventId={eventId} offers={offers.rows} failed={offers.failed} sponsors={sponsors.rows} />}
      <OfferCodeCheck eventId={eventId} />
      <SponsorCounts counts={counts.rows} failed={counts.failed} />
    </div>
  );
}
