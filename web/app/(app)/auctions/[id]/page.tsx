import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { confirmCardHold, releaseCardHolds } from "@features/plans-billing/server";
import { auctionExtras } from "@features/marketplace/server";
import { auctionLots, getAuction, myCardHold, serverNow } from "@/lib/data/auctions";
import { getTz } from "@core/config/tz";
import { NO_PAYMENT_TEXT, overtimeText, phaseOf } from "@/lib/sales/auction";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { LotsBoard } from "@/components/auctions/lots-board";

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const metadata: Metadata = { title: "Online auction" };

// One online sale: its lots with live bids and countdowns, terms, and the bid sheet. Bids are binding
// offers; HorseGPT takes no payment.
export default async function AuctionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ hosted?: string; reserves?: string; lot?: string; bid?: string; top?: string; hold?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  // Back from Stripe: record the hold before the page asks whether there is one. The webhook records it too.
  if (sp.hold) await confirmCardHold(sp.hold).catch((e: Error) => console.error("auction.hold confirm", e.message));
  after(releaseCardHolds);
  const [{ auction: a, state, me }, lots, tz, hold] = await Promise.all([getAuction(id), auctionLots(id), getTz(), myCardHold(id)]);
  if (state === "error") return <div className="mt-4"><ErrorState title="This sale didn't load" body="Nothing is lost. Bids already placed still count. Try again in a minute." /></div>;
  if (!a) {
    return <EmptyState className="mt-4" icon="clock" title={state === "missing" ? "Online auctions aren't switched on yet" : "No sale here"}
      body={state === "missing" ? "They open once the backend is switched on." : "It may have been cancelled, or the link is wrong."} action={{ label: "See online auctions", href: "/auctions" }} />;
  }
  const extras = await auctionExtras(a.id);
  const now = serverNow();
  const phase = phaseOf(a, now);
  const isHost = a.host_id === me;
  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz, timeZoneName: "short" }) : "");
  const whyNot = isHost ? "This is your sale. Bidders show to you as Bidder 1, Bidder 2." : phase === "upcoming" ? `Bidding opens ${when(a.starts_at)}.` : null;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-4">
      <p className="text-[15px]"><Link href="/auctions">All online auctions</Link></p>
      <PageHeader title={a.title} sub={
        <span className="flex flex-wrap items-center gap-2">
          <Badge tone={phase === "live" ? "ok" : phase === "upcoming" ? "teal" : "neutral"}>{phase === "live" ? "Live" : phase === "upcoming" ? "Upcoming" : phase === "draft" ? "Draft" : "Closed"}</Badge>
          <span>{phase === "upcoming" ? `Opens ${when(a.starts_at)}` : phase === "closed" ? `Closed ${when(a.ends_at)}` : `Lot 1 closes ${when(a.ends_at)}; the rest one minute apart`}</span>
        </span>
      } />
      {sp.hosted === "1" && isHost && (
        <p role="status" className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2.5 font-semibold"><Icon name="check" className="mt-0.5 shrink-0 text-ok" />Your sale is published. Share this page with buyers.</p>
      )}
      {sp.reserves === "0" && isHost && (
        <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2">Reserve prices couldn&apos;t be saved yet, so these lots have no reserve. Withdraw a lot before it sells if the price is too low.</p>
      )}
      {a.description && <p className="max-w-prose">{a.description}</p>}
      {extras.video && <p><a href={extras.video} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold underline">Watch the sale video</a></p>}

      {lots.state === "error" ? <ErrorState title="The lots didn't load" body="Bids already placed still count. Try again in a minute." />
        : lots.state === "missing" ? <EmptyState icon="clock" title="Bidding isn't switched on yet" body="The lots show here once it is." action={{ label: "Back to Online auctions", href: "/auctions" }} />
        : !lots.rows.length ? <EmptyState icon="horse" title="No lots in this sale yet" body={isHost ? "Add lots from your active listings." : "Lots appear when the host adds them."} action={isHost ? { label: "Post a listing", href: "/market/new" } : { label: "See other sales", href: "/auctions" }} />
        : <LotsBoard auctionId={a.id} initial={lots.rows} canBid={!isHost && phase === "live"} whyNot={whyNot} serverNow={now}
          openLot={/^\d{1,4}$/.test(sp.lot ?? "") ? Number(sp.lot) : null} presetBid={/^\d{1,8}$/.test(sp.bid ?? "") ? sp.bid! : null}
          presetTop={/^\d{1,8}$/.test(sp.top ?? "") ? sp.top! : null} cardHold={hold} holdMissed={Boolean(sp.hold && hold && !hold.held)} overtime={extras.overtime} deals={extras.deals} />}

      <Card tone="cream" className="grid gap-2 text-[15.5px]">
        <h2 className="text-[17px]">How bidding works</h2>
        <ul className="grid list-disc gap-1 pl-5">
          <li>Each bid is a binding offer to buy at that price if you win, under the terms below.</li>
          {extras.overtime > 0 && <li>{overtimeText(extras.overtime)}</li>}
          <li>Each lot closes on its own clock.</li>
          {hold && <li>Your first bid in a sale needs a {usd(hold.cents)} hold on your card. It isn&apos;t a charge, and it is let go when the sale ends.</li>}
          <li>A top bid lets the system bid for you, one step at a time, only as needed.</li>
          <li>Reserve: if a lot doesn&apos;t reach the seller&apos;s reserve, it doesn&apos;t sell.</li>
          <li>{NO_PAYMENT_TEXT} Get a vet check and papers before money changes hands.</li>
        </ul>
      </Card>
      {a.terms && (
        <Card className="grid gap-1">
          <h2 className="text-[17px]">Sale terms from the host</h2>
          <p className="whitespace-pre-line long-text">{a.terms}</p>
          {Number(a.buyer_premium_pct) > 0 && <p className="text-[15px]">Buyer&apos;s premium: {Number(a.buyer_premium_pct)}%, paid to the host, not to HorseGPT.</p>}
        </Card>
      )}
    </div>
  );
}
