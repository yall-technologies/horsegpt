import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button, ConfirmButton, EmptyState, PageHeader } from "@core/ui";
import { Field, TextInput } from "@/components/care/fields";
import { MarketNav, Notice, PhotoBox } from "@/components/market/bits";
import { signPaths } from "@/lib/data/market";
import { usd } from "@/lib/market/core";
import { answerOffer } from "../actions/offer-answer";
import { readRows } from "../data/call";
import { iAmUnder18 } from "../data/shop-read";
import { QUIET_LINE } from "../domain/deal-state";
import { isUuid, TEXT } from "../domain/form";
import { OFFER_STATUS, sellerParentWords, timeLeft } from "../domain/offer-words";
import { AdActForm } from "./ad-act-form";
import { ParentWrites } from "./parent-writes";
import { Box, linkClass, Section } from "./section";
import { Fact, VisitCard, type Visit } from "./visit-card";

type Offer = {
  id: string; listing_id: string; title: string; photo_path: string | null; asking_cents: number | null; amount_cents: number; deposit_cents: number | null;
  note: string | null; status: string; mine: boolean; from_buyer: boolean; my_turn: boolean; other_label: string; expires_at: string; order_id: string | null; seller_parent: string | null;
};
type Deal = { id: string; title: string; amount_cents: number; status: string; side: string; other_name: string; done_at: string | null; cancelled_at: string | null; problem_at: string | null; cancel_asked_at: string | null };

const dealWords = (d: Deal) => (d.cancelled_at ? "Called off" : d.status === "refunded" ? "Money given back" : d.done_at || d.status === "settled" ? "Done" : d.problem_at ? "A problem is open" : d.cancel_asked_at ? "One side asked to call it off" : "Going on");
const ASKED = "waiting_seller_parent";
const link = `${linkClass} inline-flex min-h-11 items-center`;

/** Offers sent and got, visits asked for, and the member's deals. */
export async function OffersPage({ searchParams }: { searchParams: Promise<{ done?: string; deal?: string }> }) {
  const sp = await searchParams;
  const { userId } = await db();
  if (!userId) redirect("/sign-in?next=/market/offers");
  const offersOn = await readLiveFlag("market_offers");
  const [offers, visits, deals, minor] = await Promise.all([
    readRows<Offer>("market_offers_list", { p_listing: null }),
    readRows<Visit>("market_visits_list"),
    readRows<Deal>("market_deals_list", { p_order: null, p_cases: false }),
    iAmUnder18(),
  ]);
  // Switched off, only what already waits for a parent still shows, so either side can take it back.
  const rows = offers.rows.filter((o) => offersOn || o.status === ASKED);
  const urls = await signPaths(rows.map((o) => o.photo_path ?? ""));

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <div className="grid gap-1">
        <PageHeader title="Offers and deals" sub="Offers you sent and got, visits, and your deals. You pay each other; HorseGPT takes no payment here." />
        <MarketNav current="offers" />
      </div>
      {sp.done === "counter" && <Notice>Your price is sent.</Notice>}
      {sp.done === "accept" && isUuid(sp.deal) && <Notice><span>You said yes.</span> <Link href={`/market/deals/${sp.deal}`} className="underline">Open the deal</Link></Notice>}

      {sp.done === "parent" && <Notice>You said yes to the price. It&rsquo;s a deal once the seller&rsquo;s parent or guardian says yes too.</Notice>}

      <Section id="offers" title="Offers">
        {!offersOn && <p>Offers are switched off right now. Ask the seller by message.</p>}
        {offersOn && offers.failed && <p role="alert">Your offers didn&rsquo;t load. Refresh to try again.</p>}
        {offersOn && !offers.failed && !offers.rows.length && <EmptyState icon="ribbon" title="No offers yet" body="Offers you send and offers on your ads show here." action={{ label: "Browse the marketplace", href: "/market" }} />}
        <ul className="grid gap-3" aria-label="Offers">
          {rows.map((o) => {
            const iMade = o.mine === o.from_buyer;
            const asked = o.status === ASKED;
            const mySale = minor && !o.mine;
            const left = o.status === "open" || asked ? timeLeft(o.expires_at) : "";
            const canTakeBack = asked || (iMade && (o.status === "open" || o.status === "waiting_parent"));
            return (
              <li key={o.id} aria-label={o.title}>
                <Box>
                  <div className="flex gap-3">
                    <PhotoBox url={o.photo_path ? urls.get(o.photo_path) : null} alt="" className="h-20 w-24 shrink-0 rounded-[12px]" sizes="96px" />
                    <div className="min-w-0">
                      <h3 className="text-[17px] long-text"><Link href={`/market/${o.listing_id}`} className="text-ink" data-no-translate>{o.title}</Link></h3>
                      <p className="text-[18px] font-bold num">{usd(o.amount_cents)}</p>
                    </div>
                  </div>
                  <dl className="grid gap-1 text-[15px]">
                    <Fact label={o.mine ? "Seller" : "Buyer"}><span data-no-translate>{o.other_label}</span></Fact>
                    <Fact label="Offer from">{iMade ? "You" : "Them"}</Fact>
                    {o.asking_cents !== null && <Fact label="Asking">{usd(Number(o.asking_cents))}</Fact>}
                    {o.deposit_cents !== null && <Fact label="Deposit">{usd(o.deposit_cents)}</Fact>}
                    {o.note && <Fact label="Note"><span data-no-translate={o.note === QUIET_LINE ? undefined : true}>{o.note}</span></Fact>}
                    <Fact label="Where it stands">{o.my_turn ? "Your turn to answer" : sellerParentWords(o.status, o.seller_parent, mySale) ?? OFFER_STATUS[o.status] ?? "Closed"}</Fact>
                    {left && <Fact label="Time left">{left}</Fact>}
                  </dl>
                  {asked && (mySale
                    ? <p role="note" className="notice">You and the buyer agree on the price. It&rsquo;s a deal once your parent or guardian says yes. We told them.</p>
                    : <p role="note" className="notice">You both agree on the price. It&rsquo;s a deal once the seller&rsquo;s parent or guardian says yes. Don&rsquo;t pay before then.</p>)}
                  {o.my_turn && mySale && <p className="text-[15px] text-muted">You&rsquo;re under 18, so your parent or guardian has to say yes too before it&rsquo;s a deal.</p>}
                  {o.order_id && <Link href={`/market/deals/${o.order_id}`} className={link}>Open the deal</Link>}
                  <AdActForm action={answerOffer} className="grid gap-2">
                    <input type="hidden" name="offer" value={o.id} />
                    {o.my_turn && (
                      <>
                        <ConfirmButton className="btn btn-primary" name="answer" value="accept" label="Accept" confirmLabel="Yes, accept it" />
                        <ConfirmButton className="btn btn-secondary" name="answer" value="decline" label="Decline" confirmLabel="Yes, decline it" />
                      </>
                    )}
                    {canTakeBack && <ConfirmButton className="btn btn-ghost" name="answer" value="take_back" label="Take it back" confirmLabel="Yes, take it back" />}
                  </AdActForm>
                  {o.my_turn && (
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Name another price</summary>
                      {/* A form of its own, so Enter in the price box can never press Accept. */}
                      <AdActForm action={answerOffer} className="grid gap-2">
                        <input type="hidden" name="offer" value={o.id} />
                        <input type="hidden" name="answer" value="counter" />
                        <Field label="Your price in dollars" htmlFor={`p-${o.id}`}><TextInput id={`p-${o.id}`} name="price" inputMode="decimal" autoComplete="off" required /></Field>
                        {minor ? <ParentWrites /> : <Field label="Note (optional)" htmlFor={`n-${o.id}`}><TextInput id={`n-${o.id}`} name="note" maxLength={TEXT.body} /></Field>}
                        <Button type="submit" variant="secondary" className="justify-self-start">Send your price</Button>
                      </AdActForm>
                    </details>
                  )}
                </Box>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="visits" title="Visits and trials">
        {visits.failed && <p role="alert">Your visits didn&rsquo;t load. Refresh to try again.</p>}
        {!visits.failed && !visits.rows.length && <p className="text-muted">No visits asked for yet.</p>}
        <ul className="grid gap-3" aria-label="Visits and trials">
          {visits.rows.map((v) => (
            <VisitCard key={v.id} visit={v} words={!minor} />
          ))}
        </ul>
      </Section>

      <Section id="deals" title="Your deals">
        {deals.failed && <p role="alert">Your deals didn&rsquo;t load. Refresh to try again.</p>}
        {!deals.failed && !deals.rows.length && <p className="text-muted">No deals yet.</p>}
        <ul className="grid gap-2" aria-label="Your deals">
          {deals.rows.map((d) => (
            <li key={d.id}>
              <Box>
                <Link href={`/market/deals/${d.id}`} className={link}><span data-no-translate className="long-text">{d.title}</span></Link>
                <p className="flex flex-wrap gap-x-3 text-[15px]"><span className="font-bold num">{usd(d.amount_cents)}</span><span>{d.side === "seller" ? "You are selling" : "You are buying"}</span><span data-no-translate>{d.other_name}</span><span className="font-semibold">{dealWords(d)}</span></p>
              </Box>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
