import Link from "next/link";
import { Badge, Card, ErrorState } from "@core/ui";
import { listBidFlags, type FlaggedPerson } from "../server/bid-flags";
import { decideBidFlagAction } from "../services/decide-bid-flag-action";
import { Section, when } from "./bits";
import { ReasonForm } from "./reason-form";

const CENTS = 100;
const TIE: Record<string, string> = {
  owns_this_horse: "Owns part of this horse",
  cares_for_this_horse: "Trains or cares for this horse",
  owns_a_horse_together: "Owns a horse with the seller",
  same_barn: "Same barn as the seller",
};
const usd = (c: number) => (c / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const Person = ({ p }: { p: FlaggedPerson }) => (p.no ? <Link href={`/members/${p.no}`} className="underline">{p.name}</Link> : <>{p.name}</>);

/** Auction bids from someone tied to the seller, with why, and staff's two answers. The bid counts until staff say otherwise. */
export async function BidFlags() {
  const { rows, state } = await listBidFlags();
  return (
    <Section id="bid-flags" title="Bidders tied to the seller" sub="These bids still count. Plenty of people honestly buy from a barn mate, so look before you stop a lot.">
      {state !== "ok" ? <ErrorState title="Flagged bids can't be read right now" body="Reload to try again. Nothing was changed." />
        : !rows.length ? <p className="text-muted">None waiting.</p>
        : (
          <ul className="grid gap-3">
            {rows.map((b) => (
              <li key={b.id}>
                <Card className="grid gap-3">
                  <h3 className="text-[17px] long-text"><Link href={`/auctions/${b.auctionId}`} className="underline">{b.sale}</Link>{b.lotNo != null && `, lot ${b.lotNo}`}{b.priceCents != null && ` at ${usd(b.priceCents)}`}</h3>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
                    <dt className="font-semibold">Bidder</dt><dd><Person p={b.bidder} /></dd>
                    <dt className="font-semibold">Seller</dt><dd><Person p={b.seller} /></dd>
                    <dt className="font-semibold">First bid</dt><dd>{when(b.at)}</dd>
                  </dl>
                  <p className="flex flex-wrap gap-1.5">{b.ties.map((t) => <Badge key={t} tone="gold">{TIE[t] ?? t}</Badge>)}</p>
                  <ReasonForm action={decideBidFlagAction} hidden={{ flag: b.id }} idPrefix={`bf-${b.id}`} reasonLabel="Your reason (saved in the audit log)"
                    buttons={[
                      { value: "clear", label: "The bid is fine" },
                      { value: "stop", label: "Stop this lot", variant: "danger", confirm: "Tap again to stop the lot" },
                    ]} />
                </Card>
              </li>
            ))}
          </ul>
        )}
    </Section>
  );
}
