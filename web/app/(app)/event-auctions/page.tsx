import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs } from "@/components/ui/tabs";
import { dollars, timeLeft } from "@/lib/auction";
import { listLots, lotPhase, photoUrls, type Lot, type LotFilter } from "@/lib/data/event-auctions";

export const metadata: Metadata = { title: "Event auctions" };
export const dynamic = "force-dynamic";

const TABS: { key: LotFilter; label: string }[] = [
  { key: "open", label: "Open now" }, { key: "bids", label: "My bids" }, { key: "mine", label: "My lots" }, { key: "ended", label: "Ended" },
];
const EMPTY: Record<LotFilter, { title: string; body: string }> = {
  open: { title: "No lots open right now", body: "Horses and gear members put up for bidding show here. Selling? List a lot." },
  bids: { title: "You haven't bid yet", body: "Lots you bid on show here, with whether you're winning." },
  mine: { title: "You haven't listed anything", body: "List a horse or an item. You set the start, the step, an optional reserve and when bidding ends." },
  ended: { title: "No finished auctions yet", body: "Lots whose bidding has ended show here." },
};

// Online auctions for members: open lots, your bids, your lots, ended. No payment is taken in HorseGPT.
export default async function AuctionsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: t } = await searchParams;
  const tab = (TABS.find((x) => x.key === t)?.key ?? "open") as LotFilter;
  const r = await listLots(tab);
  const covers = await photoUrls(r.rows.map((l) => l.photo_paths[0]).filter(Boolean));
  let ci = 0;
  const now = new Date();
  return (
    <>
      <PageHeader title="Event auctions" sub="Bid on horses and gear from members. HorseGPT takes no payment: winner and seller settle up themselves."
        action={r.state === "missing" ? undefined : <ButtonLink href="/event-auctions/new" icon="plus" variant="primary">List a lot</ButtonLink>} />
      {r.state !== "missing" && <Tabs label="Auction lists" current={tab} items={TABS.map((x) => ({ key: x.key, label: x.label, href: x.key === "open" ? "/event-auctions" : `/event-auctions?tab=${x.key}` }))} />}
      {r.state === "missing" ? <EmptyState icon="gavel" title="Event auctions aren't switched on yet" body="Nothing is lost. Check back soon." action={{ label: "Back to Events", href: "/events" }} />
        : r.state === "error" ? <ErrorState title="Auctions can't be read right now" body="Check your signal and try again in a minute." />
          : !r.rows.length ? <EmptyState icon="gavel" title={EMPTY[tab].title} body={EMPTY[tab].body} action={tab === "open" || tab === "mine" ? { label: "List a lot", href: "/event-auctions/new" } : undefined} />
            : (
              <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {r.rows.map((l) => <li key={l.id}><LotCard l={l} cover={l.photo_paths[0] ? covers[ci++] ?? null : null} now={now} me={r.me} /></li>)}
              </ul>
            )}
    </>
  );
}

function LotCard({ l, cover, now, me }: { l: Lot; cover: string | null; now: Date; me: string | null }) {
  const p = lotPhase(l, now);
  const winning = l.high_bidder_id === me;
  return (
    <article className="relative grid h-full grid-rows-[auto_1fr] overflow-hidden rounded-[16px] border border-line bg-card hover:border-teal">
      <div className="aspect-[4/3] bg-soft">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed storage link
          <img src={cover} alt="" className="h-full w-full object-cover" />
        ) : <div className="grid h-full place-items-center text-muted"><Icon name={l.kind === "horse" ? "horse" : "gavel"} size={40} /></div>}
      </div>
      <div className="grid content-start gap-2 p-4">
        <div className="flex flex-wrap gap-2">
          {p === "open" ? <Badge tone="teal"><Icon name="clock" size={15} />Ends in {timeLeft(l.ends_at, now)}</Badge>
            : p === "upcoming" ? <Badge>Opens soon</Badge>
              : p === "cancelled" ? <Badge>Taken down</Badge>
                : <Badge tone={l.result === "sold" ? "ok" : "neutral"}>{l.result === "sold" ? "Sold" : l.result === "no_sale" ? "Reserve not met" : l.result === "no_bids" ? "No bids" : "Ended"}</Badge>}
          {winning && p === "open" && <Badge tone="ok">You&apos;re winning</Badge>}
          {l.seller_id === me && <Badge>Your lot</Badge>}
        </div>
        <h2 className="text-[18px] long-text">
          <Link href={`/event-auctions/${l.id}`} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline">{l.title}</Link>
        </h2>
        <p className="text-[15px] text-muted">{[l.kind === "horse" ? "Horse" : "Item", l.location].filter(Boolean).join(" · ")}</p>
        <p><span className="text-[15px] text-muted">{l.high_bid_cents == null ? "Starting bid " : "High bid "}</span><strong className="num text-[19px]">{dollars(l.high_bid_cents ?? l.starting_cents)}</strong>
          <span className="text-[15px] text-muted"> · {l.bid_count} {l.bid_count === 1 ? "bid" : "bids"}</span></p>
      </div>
    </article>
  );
}
