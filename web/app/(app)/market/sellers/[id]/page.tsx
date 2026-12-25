import type { Metadata } from "next";
import Link from "next/link";
import { getListing, myInquiriesFor, profileName, sellerAds, sellerReviews, sellerVerified, signedInId, signPaths } from "@/lib/data/market";
import { isUuid, ratingLabel, sinceLabel } from "@/lib/market/core";
import { Badge, EmptyState, Icon, PageHeader } from "@core/ui";
import { CardGrid, Failed, ListingCard, Notice, Stars } from "@/components/market/bits";
import { SellerSafety } from "@/components/market/seller-safety";
import { ReportForm } from "@features/trust-safety";
import { ReplyForm, ReviewForm } from "@/components/market/forms";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Seller" };

// A seller's reviews and other live ads. Buyers who contacted them about an ad can leave one review per ad.
export default async function SellerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ l?: string; reviewed?: string }> }) {
  const { id } = await params;
  const { l, reviewed: justReviewed } = await searchParams;
  const back = <Link href={l && isUuid(l) ? `/market/${l}` : "/market"} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />{l ? "Back to the ad" : "Marketplace"}</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[900px]">{back}<EmptyState icon="search" title="Seller not found" action={{ label: "Browse the marketplace", href: "/market" }} /></div>;

  const [reviews, ads, me, from] = await Promise.all([sellerReviews(id), sellerAds(id), signedInId(), l && isUuid(l) ? getListing(l) : Promise.resolve(null)]);
  const fromAd = from?.listing && from.listing.seller_id === id ? from.listing : null;
  const page = await profileName(fromAd?.profile_id ?? ads.rows.find((a) => a.profile_id)?.profile_id);
  const label = fromAd?.seller_label || page?.name || "Member seller";
  const verified = await sellerVerified(fromAd?.seller_profile_slug ?? page?.slug);
  const isMe = me === id;
  const asked = isMe ? null : await myInquiriesFor(ads.rows.map((a) => a.id).concat(fromAd ? [fromAd.id] : []));
  const reviewed = new Set(reviews.rows.filter((r) => r.reviewer_id && r.reviewer_id === me).map((r) => r.listing_id));
  const canReview = [...new Map((asked?.rows ?? []).map((q) => [q.listing_id, q])).values()]
    .map((q) => ({ id: q.listing_id, title: ads.rows.find((a) => a.id === q.listing_id)?.title ?? (fromAd?.id === q.listing_id ? fromAd.title : "An ad you asked about") }))
    .filter((a) => !reviewed.has(a.id));
  const avg = reviews.rows.length ? reviews.rows.reduce((s, r) => s + r.rating, 0) / reviews.rows.length : null;
  const urls = await signPaths(ads.rows.map((a) => (Array.isArray(a.photos) ? a.photos[0]?.path : "") ?? ""));

  return (
    <div className="mx-auto grid max-w-[1000px] gap-1">
      {back}
      <PageHeader title={label} sub={<span className="inline-flex flex-wrap items-center gap-2">
        {avg != null && <Stars rating={avg} />}<span>{ratingLabel(avg, reviews.rows.length)}</span>
        {verified && <Badge tone="ok"><Icon name="shield" size={14} />Verified page</Badge>}
        {page && <Link href={`/profiles/${page.slug}`} className="underline">See their page</Link>}
      </span>} />

      {justReviewed && <div className="mb-4"><Notice>Thanks. Your review is posted.</Notice></div>}
      {canReview.length > 0 && (
        <section aria-labelledby="leave-h" className="mb-5 grid gap-3 rounded-[16px] border border-line bg-side p-4">
          <h2 id="leave-h" className="text-[19px]">Review this seller</h2>
          <p className="text-[15px] text-muted">You contacted them about {canReview.length === 1 ? need(canReview[0], "canReview[0]").title : "their ads"}. Be fair and stick to what happened.</p>
          <ReviewForm sellerId={id} ads={canReview} from={l && isUuid(l) ? l : null} />
        </section>
      )}

      <section aria-labelledby="rev-h" className="mb-6 grid gap-3">
        <h2 id="rev-h" className="text-[19px]">Reviews</h2>
        {reviews.state === "error" ? <Failed what="reviews" href={`/market/sellers/${id}`} />
          : !reviews.rows.length ? <EmptyState icon="ribbon" title={reviews.state === "missing" ? "Reviews aren't switched on yet" : "No reviews yet"} body="Buyers who contact a seller about an ad can review them afterward." />
          : (
            <ul className="grid gap-2" aria-label="Reviews">
              {reviews.rows.map((r) => (
                <li key={r.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
                  <p className="flex flex-wrap items-center gap-2"><Stars rating={r.rating} /><span className="text-[15px] text-muted">A buyer · {sinceLabel(r.created_at)}</span></p>
                  {r.body && <p className="max-w-prose whitespace-pre-line long-text">{r.body}</p>}
                  {r.reply ? <p className="rounded-[12px] bg-side px-3 py-2 text-[15px]"><span className="font-semibold">Seller&rsquo;s reply: </span>{r.reply}</p>
                    : isMe ? <ReplyForm id={r.id} /> : null}
                </li>
              ))}
            </ul>
          )}
      </section>

      <section aria-labelledby="ads-h" className="grid gap-3">
        <h2 id="ads-h" className="text-[19px]">Live ads</h2>
        {ads.state === "error" ? <Failed what="their ads" href={`/market/sellers/${id}`} />
          : !ads.rows.length ? <p className="text-muted">No live ads right now.</p>
          : <CardGrid label="Their live ads">{ads.rows.map((a) => {
              const photo = Array.isArray(a.photos) ? a.photos[0]?.path : null;
              return <li key={a.id}><ListingCard c={{ id: a.id, kind: a.kind, title: a.title, price_cents: a.price_cents, price_mode: a.price_mode, breed: null, sex: null, foal_year: null,
                city: null, state: null, featured: false, saved: false, photo_url: photo ? urls.get(photo) ?? null : null }} /></li>;
            })}</CardGrid>}
      </section>
      {!isMe && (
        <div className="mt-6 grid gap-2 border-t border-line pt-4">
          <ReportForm kind="member" id={id} what="this seller" />
          <SellerSafety sellerId={id} back={`/market/sellers/${id}`} />
        </div>
      )}
    </div>
  );
}
