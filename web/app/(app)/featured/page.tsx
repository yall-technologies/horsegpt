import type { Metadata } from "next";
import Link from "next/link";
import { FeatureButtons, HorseSaleForm } from "@/components/featured/forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listKinds, listListings, myHorses, myPlacements, type Listing } from "@/lib/data/featured";
import { featuredLeft, isFeatured, money, sortFeaturedFirst, stripeTestKey } from "@/lib/featured";
import { longDate } from "@/lib/care-dates";

export const metadata: Metadata = { title: "For sale" };

const STATUS: Record<string, string> = { pending: "Not paid", paid: "Paid", cancelled: "Cancelled", expired: "Ended" };

// Members' horses and stock for sale, featured listings first. Owners pay (Stripe TEST mode) to feature for 7 or 30 days.
export default async function Featured({ searchParams }: { searchParams: Promise<{ cancelled?: string }> }) {
  const sp = await searchParams;
  const [listings, kinds, mine, horses] = await Promise.all([listListings(), listKinds(), myPlacements(), myHorses()]);
  const payOn = Boolean(stripeTestKey());
  const kindBy = new Map(kinds.rows.map((k) => [k.kind, k]));
  const rows = sortFeaturedFirst(listings.rows.map((l) => ({ ...l, featuredUntil: l.featured_until, listedAt: l.listed_at })));
  const own = rows.filter((l) => l.is_mine);
  return (
    <>
      <PageHeader title="For sale" sub="Horses and stock members are selling. Featured listings show first." />
      {sp.cancelled && <p role="status" className="mb-4 rounded-[12px] border border-line bg-side px-3 py-2">Payment cancelled. Nothing was charged.</p>}
      {listings.state === "error" ? <ErrorState title="The for-sale list didn't load." body="It may be a weak signal. Reload the page to try again." /> : (
        <div className="grid gap-8">
          <section aria-labelledby="mine-h" className="grid gap-3">
            <h2 id="mine-h" className="text-[19px]">Your listings</h2>
            {!payOn && <p className="flex items-start gap-2 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]"><Icon name="lock" className="mt-0.5 shrink-0" />Payments aren&rsquo;t switched on yet, so featuring is paused. Your listings still show below.</p>}
            {own.length === 0 ? <p className="text-muted">You have nothing for sale. List a horse below, or tick &ldquo;For sale&rdquo; on an animal in <Link href="/stock" className="underline">Cattle and stock</Link>.</p> : (
              <ul className="grid gap-3 md:grid-cols-2">
                {own.map((l) => {
                  const k = kindBy.get(l.kind);
                  return (
                    <li key={`${l.kind}-${l.item_id}`}><Card className="grid gap-3">
                      <ListingHead l={l} />
                      {k && <FeatureButtons kind={l.kind} item={l.item_id} title={l.title} p7={money(k.price_7_cents)} p30={money(k.price_30_cents)} on={payOn} already={isFeatured(l.featured_until)} />}
                    </Card></li>
                  );
                })}
              </ul>
            )}
            {horses.rows.length > 0 && <Card tone="cream"><h3 className="mb-3 text-[17px]">List one of your horses</h3>
              <HorseSaleForm horses={horses.rows.map((h) => ({ id: h.id, label: h.barn_name || h.name, status: h.sale_status }))} /></Card>}
          </section>

          <section aria-labelledby="all-h" className="grid gap-3">
            <h2 id="all-h" className="text-[19px]">All listings ({rows.length})</h2>
            {rows.length === 0 ? <EmptyState icon="flag" title={listings.state === "missing" ? "The for-sale list isn't switched on yet" : "Nothing for sale yet"} body="When members list a horse or stock for sale, it shows here." /> : (
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {rows.map((l) => <li key={`${l.kind}-${l.item_id}`}><Card className={`h-full ${isFeatured(l.featured_until) ? "border-gold" : ""}`}><ListingHead l={l} /></Card></li>)}
              </ul>
            )}
          </section>

          {mine.rows.length > 0 && (
            <section aria-labelledby="pay-h" className="grid gap-2">
              <h2 id="pay-h" className="text-[19px]">Your payments</h2>
              <ul className="grid gap-2">
                {mine.rows.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2 text-[15px]">
                    <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{p.title}</span> · {p.days} days · {money(p.amount_cents)} · {longDate(p.created_at.slice(0, 10))}</span>
                    <Badge tone={p.status === "paid" ? "ok" : "neutral"}>{STATUS[p.status] ?? p.status}</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-[14px] text-muted">Test payments only. No real money is taken.</p>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function ListingHead({ l }: { l: Listing }) {
  const on = isFeatured(l.featured_until);
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-center gap-2 font-bold long-text">
        {on && <Badge tone="gold">Featured</Badge>}{l.title}{l.is_mine && <Badge tone="teal">Yours</Badge>}
      </p>
      {l.detail && <p className="text-[15px] text-muted long-text">{l.detail}</p>}
      {on && l.is_mine && <p className="text-[14px] text-muted">{featuredLeft(l.featured_until!)}</p>}
    </div>
  );
}
