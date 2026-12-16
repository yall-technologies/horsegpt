import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { ActForm } from "@/components/events-extra/act-form";
import { BidPanel } from "@/components/events-extra/bid-panel";
import { dollars, minNextBid } from "@/lib/auction";
import { bidHistory, getLot, lotContact, lotPhase, photoUrls } from "@/lib/data/event-auctions";
import { cancelLotAction, editLotAction } from "../actions";

export const metadata: Metadata = { title: "Auction lot" };
export const dynamic = "force-dynamic";

const RESULT: Record<string, string> = { sold: "Sold", no_sale: "Ended: reserve not met", no_bids: "Ended: no bids" };

// One lot: photos, details, the bid box (live), and after it ends, the winner and seller see each other's page.
export default async function LotPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ listed?: string }> }) {
  const { id } = await params;
  const { listed } = await searchParams;
  const { lot, state, me } = await getLot(id);
  if (state === "missing") return <><PageHeader title="Auctions" /><EmptyState icon="gavel" title="Auctions aren't switched on yet" body="Nothing is lost. Check back soon." /></>;
  if (state === "error") return <><PageHeader title="Auctions" /><ErrorState title="This lot can't be read right now" body="Check your signal and try again in a minute." /></>;
  if (!lot) notFound();
  const [photos, hist, contact] = await Promise.all([photoUrls(lot.photo_paths), bidHistory(id), lot.result === "sold" ? lotContact(id) : Promise.resolve(null)]);
  const now = new Date();
  const p = lotPhase(lot, now);
  const isSeller = lot.seller_id === me;
  const won = lot.result === "sold" && lot.winner_id === me;
  return (
    <>
      <PageHeader title={lot.title} sub={[lot.kind === "horse" ? "Horse" : "Item", lot.location].filter(Boolean).join(" · ")}
        action={<ButtonLink href="/event-auctions" variant="ghost" icon="arrowRight" className="[&>svg]:rotate-180">All lots</ButtonLink>}>
        <div className="mt-2 flex flex-wrap gap-2">
          {p === "cancelled" ? <Badge>Taken down</Badge> : lot.result ? <Badge tone={lot.result === "sold" ? "ok" : "neutral"}>{RESULT[lot.result]}</Badge> : null}
          {isSeller && <Badge>Your lot</Badge>}
        </div>
      </PageHeader>
      {listed === "1" && <p role="status" className="mb-4 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3">Listed. Members can bid {p === "upcoming" ? "once bidding opens" : "now"}.</p>}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="grid content-start gap-4 lg:col-start-1 lg:row-start-1">
          {photos.length ? (
            <ul className="grid grid-cols-2 gap-2" aria-label="Photos">
              {photos.map((u, i) => (
                <li key={u} className={i === 0 ? "col-span-2" : ""}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed storage link */}
                  <img src={u} alt={i === 0 ? `Photo of ${lot.title}` : `Photo ${i + 1} of ${lot.title}`} className="aspect-[4/3] w-full rounded-[14px] border border-line object-cover" />
                </li>
              ))}
            </ul>
          ) : <div className="grid aspect-[4/3] place-items-center rounded-[14px] border border-line bg-soft text-muted"><Icon name={lot.kind === "horse" ? "horse" : "gavel"} size={48} /><span className="sr-only">No photos</span></div>}
        </div>
        <div className="grid content-start gap-4 lg:col-start-1 lg:row-start-2">
          {lot.description && <Card><h2 className="mb-2">About this lot</h2><p className="whitespace-pre-line long-text">{lot.description}</p></Card>}
          <Card tone="cream">
            <dl className="grid grid-cols-2 gap-3 text-[15.5px]">
              <div><dt className="text-muted">Starting bid</dt><dd className="font-semibold num">{dollars(lot.starting_cents)}</dd></div>
              <div><dt className="text-muted">Bid step</dt><dd className="font-semibold num">{dollars(lot.increment_cents)}</dd></div>
              <div><dt className="text-muted">Reserve</dt><dd className="font-semibold">{lot.reserve_cents == null ? "No reserve" : isSeller ? dollars(lot.reserve_cents) : "Yes (amount hidden)"}</dd></div>
              <div><dt className="text-muted">Late bids add</dt><dd className="font-semibold">{lot.soft_close_minutes ? `${lot.extend_minutes} minutes` : "No extra time"}</dd></div>
            </dl>
          </Card>
        </div>
        <div className="grid content-start gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {(p === "open" || p === "upcoming") && (
            <BidPanel lotId={lot.id} increment={lot.increment_cents} reserveCents={lot.reserve_cents} isSeller={isSeller}
              start={{ highBidCents: lot.high_bid_cents, bidCount: lot.bid_count, endsAt: lot.ends_at, youHigh: lot.high_bidder_id === me, phase: p,
                minNext: minNextBid({ highBidCents: lot.high_bid_cents, startingCents: lot.starting_cents, incrementCents: lot.increment_cents }), history: hist.rows }} />
          )}
          {p === "ended" && (
            <Card className="grid gap-3">
              <h2>{lot.result === "sold" ? (won ? "You won" : isSeller ? "Your lot sold" : "Sold") : "Bidding has ended"}</h2>
              <p className="text-[15.5px]">{lot.result === "sold" ? <>Winning bid <strong className="num">{dollars(lot.high_bid_cents)}</strong> after {lot.bid_count} {lot.bid_count === 1 ? "bid" : "bids"}.</>
                : lot.result === "no_sale" ? "The reserve wasn't met, so it didn't sell." : "No one bid on this lot."}</p>
              {contact && (
                <div className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3">
                  <p className="font-semibold">{contact.role === "seller" ? "The seller" : "The winner"}: {contact.name}</p>
                  <p className="text-[15.5px]">Open their page to message them and settle up. No payment was taken in HorseGPT.</p>
                  <Link href={`/members/${contact.member_no}`} className="inline-flex min-h-12 items-center font-semibold">Open {contact.name}&apos;s page</Link>
                </div>
              )}
              {lot.result === "sold" && !contact && <p className="text-[15px] text-muted">The winner and the seller see each other&apos;s page here.</p>}
              {hist.rows.length > 0 && (
                <details className="rounded-[12px] border border-line px-4 py-1">
                  <summary className="min-h-12 cursor-pointer content-center font-semibold">Bid history ({hist.rows.length})</summary>
                  <ol className="grid gap-1 pb-3">{hist.rows.map((b, i) => <li key={i} className="flex justify-between text-[15px]"><span>{b.is_me ? "You" : b.bidder_label}</span><span className="num font-semibold">{dollars(b.amount_cents)}</span></li>)}</ol>
                </details>
              )}
            </Card>
          )}
          {p === "cancelled" && <Card><p>The seller took this lot down. No one can bid on it.</p></Card>}
          {isSeller && lot.status === "active" && (
            <Card tone="cream" className="grid gap-3">
              <h2>Your lot</h2>
              <ActForm action={editLotAction} hidden={{ lot: lot.id }} submit="Save changes" variant="secondary">
                <Field label="Description" htmlFor="ed-desc"><TextArea id="ed-desc" name="description" maxLength={4000} defaultValue={lot.description ?? ""} /></Field>
                <Field label="Where it is" htmlFor="ed-loc"><TextInput id="ed-loc" name="location" maxLength={120} defaultValue={lot.location ?? ""} /></Field>
              </ActForm>
              {lot.bid_count === 0 ? (
                <ActForm action={cancelLotAction} hidden={{ lot: lot.id }} submit="Take the lot down" variant="danger" />
              ) : <p className="text-[15px] text-muted">Someone has bid, so the price, times and reserve are locked and the lot can&apos;t be taken down.</p>}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
