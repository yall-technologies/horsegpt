import "server-only";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, EmptyState, ErrorState, Icon, PageHeader } from "@core/ui";
import { liveNumbers } from "@core/policy/live";
import { PhotoBox } from "@/components/market/bits";
import { ReviewForm } from "@/components/market/forms";
import { signPaths } from "@/lib/data/market";
import { usd } from "@/lib/market/money";
import { dealLine, dealOver, dealSteps, mayCallOff, mayHandOver, stillReviewable, type Deal } from "../domain/deal-state";
import { isPayStep, saleLine, saleSteps } from "../domain/order-release";
import { isUuid } from "../domain/form";
import { readDeals } from "../services/deal-read";
import { dealWhen } from "../services/deal-when";
import { loadSaleRules } from "../services/sale-rules";
import { CallOffForm, HandOverForm } from "./deal-forms";
import { DealProblem } from "./deal-problem";
import { DealStepList } from "./deal-steps";
import { SaleActions } from "./sale-actions";
import { Box, Section, linkClass } from "./section";

/** One deal: the item, the money, the other person, and whose turn it is. */
export async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [found, rules, when] = await Promise.all([readDeals(id), loadSaleRules(), dealWhen()]);
  if (found.failed) return <ErrorState title="This deal didn't load" body="Nothing was lost. Refresh to try again." />;
  const d = found.rows[0];
  if (!d) return <EmptyState icon="search" title="Deal not found" body="Only the buyer and the seller can open a deal." action={{ label: "Offers and deals", href: "/market/offers" }} />;
  const photo = d.photo_path ? (await signPaths([d.photo_path])).get(d.photo_path) ?? null : null;
  const card = d.status === "paid" || d.status === "settled";
  // Problems and staff decisions have their own places here and on the desk.
  const saleButtons = card && d.side !== "staff"
    ? saleSteps({ ...d, seller_id: "", buyer_id: "" }, d.side, rules).filter(isPayStep) : [];

  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <Link href="/market/offers" className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Offers and deals</Link>
      <PageHeader title={d.title} sub={<Badge tone={d.problem_at ? "warn" : d.done_at ? "ok" : "neutral"}>{dealLine(d)}</Badge>} />
      <Box>
        <PhotoBox url={photo} alt={d.title} className="aspect-[4/3] max-w-[360px] rounded-[12px]" />
        <p className="text-[22px] font-bold num">{usd(d.amount_cents)}</p>
        {d.deposit_cents != null && <p><span>Deposit:</span> <span className="num">{usd(d.deposit_cents)}</span></p>}
        {d.terms && <><h2 className="text-[16px]">What you agreed</h2><p className="max-w-prose whitespace-pre-line long-text">{d.terms}</p></>}
        {d.listing_id && <p><Link href={`/market/${d.listing_id}`} className={linkClass}>See the ad</Link></p>}
        <p><span>{d.side === "buyer" ? "Seller:" : d.side === "seller" ? "Buyer:" : "Between:"}</span> <span className="font-semibold">{d.other_name}</span></p>
        {d.side !== "staff" && <div><ButtonLink href={`/messages/new?to=${d.other_id}`} icon="envelope">Message them</ButtonLink></div>}
      </Box>
      <p className="max-w-prose">{card ? "This one was paid by card. It is paid out after the buyer releases it." : "HorseGPT doesn't hold money for this sale. The buyer and seller pay each other."}</p>

      {d.cancelled_at && <Box><p className="font-semibold">This deal was called off.</p>{d.cancel_reason && <p className="whitespace-pre-line long-text">{d.cancel_reason}</p>}</Box>}
      {(d.refund_due_at || d.status === "refunded") && (
        <Box><p className="font-semibold">{d.status === "refunded" ? "The buyer got their money back." : "A refund is on its way to the buyer."}</p>
          {d.refund_reason && <p className="whitespace-pre-line long-text">{d.refund_reason}</p>}</Box>
      )}

      {!d.cancelled_at && (
        <Section id="steps" title="Steps">
          <DealStepList order={d.id} side={d.side} steps={dealSteps(d, rules.problemFreezes)} when={when} />
          {card && !dealOver(d) && <p>{saleLine({ ...d, seller_id: "", buyer_id: "" }, d.side === "staff" ? "admin" : d.side, rules)}</p>}
          {saleButtons.length > 0 && <SaleActions order={d.id} steps={saleButtons} />}
          {d.done_at && <p className="font-semibold">The deal is done.</p>}
        </Section>
      )}

      <HandOver deal={d} />
      {d.paper_id && (
        <Section id="paper" title="The paper to sign">
          <p>{d.paper_status === "signed" ? "Both sides have signed." : "Read it and sign it. It can be changed until it is signed."}</p>
          <div><ButtonLink href={`/deal-papers/${d.paper_id}`} icon="pencil">Open the paper</ButtonLink></div>
        </Section>
      )}
      <DealProblem deal={d} when={when} />
      <Review deal={d} />
      {mayCallOff(d) && <CallOffForm order={d.id} />}
      {d.side === "staff" && <p><Link href="/market/desk" className={linkClass}>Go to the staff desk</Link></p>}
    </div>
  );
}

// A horse in the seller's records: the record goes to the buyer, who accepts it.
function HandOver({ deal }: { deal: Deal }) {
  if (!deal.horse_id || deal.side === "staff" || deal.cancelled_at) return null;
  const line = deal.handover === "accepted" || deal.handover === "approved" ? "The buyer has the horse's record."
    : deal.handover === "pending" ? "The record is waiting for the buyer to accept it."
    : deal.handover ? "The record wasn't accepted. It can be sent again."
    : deal.side === "seller" ? "Once you have the money, send the horse's record to the buyer."
    : "The seller can send you the horse's record once they have the money.";
  return (
    <Section id="record" title="The horse's record">
      <p>{line}</p>
      {deal.side === "buyer" && deal.handover === "pending" && <p><Link href="/needs-you" className={linkClass}>Accept or turn it down</Link></p>}
      {mayHandOver(deal) && <HandOverForm order={deal.id} />}
    </Section>
  );
}

// The buyer reviews the seller once, within the set days after the deal is done.
async function Review({ deal }: { deal: Deal }) {
  const done = deal.done_at ?? (deal.status === "settled" ? deal.created_at : null);
  if (deal.side !== "buyer" || !done || !deal.listing_id) return null;
  if (deal.reviewed) return <p><Link href={`/market/sellers/${deal.other_id}`} className={linkClass}>See your review of this seller</Link></p>;
  const { deal_review_days: days } = await liveNumbers(["deal_review_days"]);
  if (!stillReviewable(done, days)) return null;
  return (
    <Section id="review" title="Review the seller" sub="Be fair and stick to what happened.">
      <ReviewForm sellerId={deal.other_id} ads={[{ id: deal.listing_id, title: deal.title }]} from={deal.listing_id} />
    </Section>
  );
}
