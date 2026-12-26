import "server-only";
import Link from "next/link";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button, ConfirmButton, Icon } from "@core/ui";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { perMonth, usd, type Kind } from "@/lib/market/core";
import { buyAd } from "../actions/offer-buy";
import { makeOffer } from "../actions/offer-make";
import { reportAd } from "../actions/report-ad";
import { readRows } from "../data/call";
import { iAmUnder18 } from "../data/shop-read";
import { TEXT } from "../domain/form";
import { REPORT_REASONS } from "../domain/report-reasons";
import { AdActForm } from "./ad-act-form";
import { ParentWrites } from "./parent-writes";
import { Box, linkClass } from "./section";
import { VisitForm } from "./visit-form";

type Ad = { id: string; kind: Kind; status: string; price_cents: number | null; price_mode: string | null };
type Deal = { id: string; listing_id: string | null; cancelled_at: string | null; status: string; side: string };
type Offer = { id: string; mine: boolean; status: string; amount_cents: number };

const summary = "flex min-h-12 cursor-pointer items-center gap-2 font-semibold";

/** What a buyer can do on an ad besides writing to the seller: buy, offer, ask to come, report. */
export async function AdBuyerPanel({ ad }: { ad: Ad }) {
  const { sb, userId } = await db();
  if (!userId) return null;
  const [offersOn, deals, offers, special, reply, minor] = await Promise.all([
    readLiveFlag("market_offers"),
    readRows<Deal>("market_deals_list", { p_order: null, p_cases: false }),
    readRows<Offer>("market_offers_list", { p_listing: ad.id }),
    sb.from("market_saver_prices").select("id, amount_cents").eq("listing_id", ad.id).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1),
    sb.rpc("listing_first_reply", { p_listing: ad.id }),
    iAmUnder18(),
  ]);
  const deal = deals.rows.find((d) => d.listing_id === ad.id && !d.cancelled_at && d.status !== "refunded");
  const open = offers.rows.find((o) => o.mine && (o.status === "open" || o.status === "waiting_parent"));
  const saver = (special.data?.[0] ?? null) as { id: string; amount_cents: number } | null;
  const firstReply = typeof reply.data === "string" ? reply.data : "";
  const live = ad.status === "active";
  const takesOffers = offersOn && live && ad.price_mode !== "auction" && ad.price_mode !== "free";
  const asking = !perMonth(ad.kind) && ["fixed", "obo", "adoption_fee"].includes(ad.price_mode ?? "") ? ad.price_cents : null;
  const price = saver ? Number(saver.amount_cents) : asking === null ? null : Number(asking);

  return (
    <>
      {deal && (
        <Box>
          <p className="font-semibold">You have a deal on this.</p>
          <Link href={`/market/deals/${deal.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Open the deal</Link>
        </Box>
      )}
      {!deal && ad.status === "pending" && <Box><p className="font-semibold">Somebody has a deal on this.</p></Box>}
      {firstReply && <Box><p className="font-semibold">The seller&rsquo;s first reply</p><p className="whitespace-pre-line long-text">{firstReply}</p></Box>}
      {live && !deal && (price !== null || takesOffers) && (
        <Box>
          {price !== null && (
            <AdActForm action={buyAd} label="Buy this">
              <input type="hidden" name="listing" value={ad.id} />
              <input type="hidden" name="seen" value={price} />
              {saver && <input type="hidden" name="special" value={saver.id} />}
              {saver && <p className="font-semibold">A special price for members who saved this ad.</p>}
              <p className="text-[15px]">This opens a deal with the seller at <span className="font-bold num">{usd(price)}</span></p>
              <ConfirmButton className="btn btn-primary" label={saver ? "Buy at the special price" : "Buy at this price"} confirmLabel="Yes, I am buying it" />
              <p className="text-[14.5px] text-muted">You pay the seller yourself. HorseGPT takes no payment here.</p>
            </AdActForm>
          )}
          {takesOffers && (
            <details open={Boolean(open)}>
              <summary className={summary}><Icon name="ribbon" />Make an offer</summary>
              <AdActForm action={makeOffer} label="Make an offer">
                <input type="hidden" name="listing" value={ad.id} />
                {open ? (
                  <p>You have an offer on this ad for <span className="font-bold num">{usd(open.amount_cents)}</span> <Link href="/market/offers" className={linkClass}>See your offers</Link></p>
                ) : (
                  <>
                    <Field label="Your offer in dollars" htmlFor="o-offer"><TextInput id="o-offer" name="offer" inputMode="decimal" autoComplete="off" required /></Field>
                    <Field label="Deposit in dollars (optional)" htmlFor="o-deposit"><TextInput id="o-deposit" name="deposit" inputMode="decimal" autoComplete="off" /></Field>
                    {minor ? <ParentWrites /> : <Field label="Note to the seller (optional)" htmlFor="o-note"><TextArea id="o-note" name="note" rows={3} maxLength={TEXT.body} /></Field>}
                    <Button type="submit" variant="primary" className="justify-self-start">Send the offer</Button>
                  </>
                )}
              </AdActForm>
            </details>
          )}
        </Box>
      )}
      {live && !deal && (
        <Box>
          <details>
            <summary className={summary}><Icon name="calendar" />Ask for a visit, trial or vet check</summary>
            <VisitForm listingId={ad.id} minor={minor} />
          </details>
        </Box>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px] font-semibold">Report this ad</summary>
        <AdActForm action={reportAd} label="Report this ad" clear>
          <input type="hidden" name="listing" value={ad.id} />
          <Field label="What is wrong?" htmlFor="r-reason">
            <Select id="r-reason" name="reason" defaultValue="" required>
              <option value="">Pick one</option>
              {REPORT_REASONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </Select>
          </Field>
          <Field label="Anything else we should know (optional)" htmlFor="r-note"><TextArea id="r-note" name="note" rows={3} maxLength={TEXT.body} /></Field>
          <Button type="submit" variant="secondary" className="justify-self-start">Send the report</Button>
        </AdActForm>
      </details>
    </>
  );
}
