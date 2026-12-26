import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { releaseCardHolds } from "@features/plans-billing/server";
import { getTz } from "@core/config/tz";
import { listAuctions, serverNow, type Auction } from "@/lib/data/auctions";
import { NO_PAYMENT_TEXT, phaseOf, type AuctionPhase } from "@/lib/sales/auction";
import { saleDay } from "@/lib/sales/format";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Online auctions" };

const TABS: { key: AuctionPhase; label: string }[] = [
  { key: "live", label: "Live" }, { key: "upcoming", label: "Upcoming" }, { key: "closed", label: "Closed" },
];
const whenIn = (tz: string) => (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz, timeZoneName: "short" }) : "");

// Online auctions members host from their own listings: live, upcoming and closed. Bids are offers;
// buyer and seller settle payment themselves.
export default async function AuctionsPage({ searchParams }: { searchParams: Promise<{ tab?: string; lot?: string; bid?: string }> }) {
  const { tab: raw, lot, bid } = await searchParams;
  const tab: AuctionPhase = raw === "upcoming" || raw === "closed" || raw === "draft" ? raw : "live";
  after(releaseCardHolds);
  const [r, tz] = await Promise.all([listAuctions(), getTz()]);
  const when = whenIn(tz);
  const now = serverNow();
  const by = new Map<AuctionPhase, Auction[]>();
  for (const a of r.rows) { const p = phaseOf(a, now); by.set(p, [...(by.get(p) ?? []), a]); }
  const rows = by.get(tab) ?? [];
  // "Bid $8,000 on lot 12": lot numbers belong to one sale, so with one live sale we go straight to its lot.
  const lotNo = /^\d{1,4}$/.test(lot ?? "") ? lot! : null;
  const bidDollars = /^\d{1,8}$/.test(bid ?? "") ? bid! : null;
  const carry = lotNo ? `?lot=${lotNo}${bidDollars ? `&bid=${bidDollars}` : ""}` : "";
  const live = by.get("live") ?? [];
  if (lotNo && tab === "live" && live.length === 1) redirect(`/auctions/${need(live[0], "live[0]").id}${carry}`);
  const drafts = by.get("draft") ?? [];
  if (tab === "closed") rows.sort((a, b) => String(b.ends_at).localeCompare(String(a.ends_at)));

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <PageHeader title="Online auctions" sub={<>Timed online sales members host from their listings. Bids are binding offers. {NO_PAYMENT_TEXT}</>}
        action={r.state === "missing" ? undefined : <ButtonLink href="/auctions/new" variant="primary" icon="plus">Host a sale</ButtonLink>} />
      {r.state !== "missing" && <Tabs label="Auctions" current={tab} items={[
        ...TABS.map((t) => ({ key: t.key, href: t.key === "live" ? "/auctions" : `/auctions?tab=${t.key}`, label: `${t.label}${by.get(t.key)?.length ? ` (${by.get(t.key)!.length})` : ""}` })),
        ...(drafts.length ? [{ key: "draft", href: "/auctions?tab=draft", label: `My drafts (${drafts.length})` }] : []),
      ]} />}
      {lotNo && live.length > 1 && <p role="status" className="rounded-[12px] border border-line bg-side px-3.5 py-3">Pick the sale that has lot {lotNo}. Its bid sheet opens ready to go.</p>}
      {r.state === "error" ? <ErrorState title="Auctions can't be read right now" body="Nothing is lost. Bids already placed still count. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="clock" title="Online auctions aren't switched on yet" body="Nothing is lost. It opens here as soon as it's ready." action={{ label: "Back to Marketplace", href: "/market" }} />
        : !rows.length ? (
          <EmptyState icon="clock" title={tab === "live" ? "No sales are live right now" : tab === "upcoming" ? "No sales coming up" : tab === "closed" ? "No closed sales yet" : "No drafts"}
            body={tab === "closed" ? "Finished sales stay here with their results." : "Host one from your active listings, or check back soon."} action={{ label: "Host a sale", href: "/auctions/new" }} />
        ) : (
          <ul className="grid gap-2">
            {rows.map((a) => {
              const p = phaseOf(a, now);
              return (
                <li key={a.id}>
                  <Link href={`/auctions/${a.id}${p === "live" ? carry : ""}`} className="grid min-h-16 gap-1 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 font-semibold long-text">{a.title}</span>
                      {a.host_id === r.me && <Badge tone="teal">Your sale</Badge>}
                      <Icon name="chevronRight" className="mt-0.5 shrink-0 text-muted" />
                    </span>
                    <span className="text-[15px] num">
                      {p === "live" ? `Live · lots start closing ${when(a.ends_at)}` : p === "upcoming" ? `Opens ${when(a.starts_at)} · closes ${when(a.ends_at)}` : p === "closed" ? `Closed ${saleDay(a.ends_at)}` : "Draft"}
                    </span>
                    <span className="text-[15px] text-muted num">{a.lot_count ?? 0} {a.lot_count === 1 ? "lot" : "lots"}{a.description ? ` · ${a.description}` : ""}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
    </div>
  );
}
