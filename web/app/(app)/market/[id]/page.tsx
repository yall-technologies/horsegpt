import type { Metadata } from "next";
import Link from "next/link";
import { getListing, myInquiriesFor, sellerVerified, sharedRecords } from "@/lib/data/market";
import {
  ageLabel, detailPairs, draftInquiry, isFeatured, isHorseKind, isUuid, KIND_LABEL, nextStatuses, NO_PAYMENT_NOTE, placeLine, priceLabel, ratingLabel, sinceWords, STATUS_LABEL, titleWord, usd,
} from "@/lib/market/core";
import { researchPrompt } from "@/lib/market/intent";
import { AdBuyerPanel, AdHeldNote, AdMarketFacts, adOwnState, ChipMatch, OwnerProof } from "@features/marketplace/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge, ButtonLink, EmptyState, Icon, buttonClass, cx } from "@core/ui";
import { Failed, Notice, PhotoBox, Stars } from "@/components/market/bits";
import { ContactPanel } from "@/components/market/contact-panel";
import { SellerSafety } from "@/components/market/seller-safety";
import { SaveButton } from "@/components/market/save-button";
import { ReportSheet } from "@/components/social/report-sheet";
import { FeatureForm, StatusButtons } from "@/components/market/forms";

export const metadata: Metadata = { title: "Ad" };

const back = <Link href="/market" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Marketplace</Link>;

export default async function ListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ posted?: string; ask?: string }> }) {
  const { id } = await params;
  const { posted, ask } = await searchParams;
  if (!isUuid(id)) return <Gone />;
  const { listing: l, state } = await getListing(id);
  if (state === "error") return <div className="mx-auto max-w-[1000px]">{back}<Failed what="this ad" href={`/market/${id}`} /></div>;
  if (state === "missing") return <div className="mx-auto max-w-[1000px]">{back}<EmptyState icon="farm" title="The marketplace isn't switched on yet" body="It opens here as soon as it's ready." action={{ label: "Back to the marketplace", href: "/market" }} /></div>;
  if (!l) return <Gone />;

  const horse = isHorseKind(l.kind);
  const [verified, records, mine, offersOn, own] = await Promise.all([
    sellerVerified(l.seller_profile_slug), horse ? sharedRecords(l) : Promise.resolve(null), l.is_mine ? Promise.resolve(null) : myInquiriesFor([l.id]),
    readLiveFlag("market_offers"), l.is_mine ? adOwnState(l.id) : Promise.resolve(null),
  ]);
  const threadId = mine?.rows.find((q) => q.dm_thread_id)?.dm_thread_id ?? null;
  const live = l.status === "active";
  const facts: [string, string][] = horse ? ([
    ["Breed", l.breed], ["Sex", titleWord(l.sex)], ["Color", l.color], ["Age", ageLabel(l.foal_year) && `${ageLabel(l.foal_year)}${l.foal_year ? ` (foaled ${l.foal_year})` : ""}`],
    ["Height", l.height_hands ? `${Number(l.height_hands).toFixed(1)} hands` : null], ["Disciplines", l.disciplines.join(", ")],
  ].filter(([, v]) => v) as [string, string][]) : [];
  const details = detailPairs(l.kind, l.details);
  const place = placeLine(l);
  const pedigreeHref = l.registry_horse_id ? `/horses/${encodeURIComponent(l.registry_horse_id)}?name=${encodeURIComponent(l.title)}` : null;
  const sellerHref = l.seller_id ? `/market/sellers/${l.seller_id}?l=${l.id}` : null;

  return (
    <article className="mx-auto grid max-w-[1080px] gap-4">
      <div>{back}</div>
      {own && <AdHeldNote parentOk={own.parent_ok} held={Boolean(own.held_at)} taken={Boolean(own.hidden_at)} />}
      {posted && (!own?.parent_ok || own.parent_ok === "yes") && (l.status === "active" ? <Notice>Your ad is live. Buyers can find it now. Share the link or feature it to show it first.</Notice> : <Notice tone="gold">Saved as a draft. Publish it from My ads when you&rsquo;re ready.</Notice>)}
      {!live && <p className="notice"><span className="font-semibold">{STATUS_LABEL[l.status] ?? "Not live"}.</span> {l.is_mine ? "Only you can see this ad right now." : "This ad isn't taking questions right now."}</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="grid min-w-0 gap-5">
          <Gallery photos={l.photos} title={l.title} />

          <header className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="teal">{KIND_LABEL[l.kind]}</Badge>
              {isFeatured(l.featured_until) && <Badge tone="gold">Featured</Badge>}
              {l.share_records && horse && <Badge tone="ok">Records shared by seller</Badge>}
            </div>
            <h1 className="long-text">{l.title}</h1>
            <p className="text-[24px] font-bold num">{priceLabel(l.price_cents, l.price_mode, l.kind)}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-muted">
              {place && <span className="inline-flex items-center gap-1"><Icon name="pin" size={16} />{place}</span>}
              <span>Posted {sinceWords(l.created_at)}</span>
              <span className="num">{l.views.toLocaleString()} view{l.views === 1 ? "" : "s"}</span>
            </p>
            {l.lot_id && (
              <p className="notice">In an online auction: current bid {l.current_cents ? usd(l.current_cents) : "none yet"}{l.reserve_met ? ", reserve met" : ""}. <Link href="/auctions" className="underline">See the auction</Link></p>
            )}
          </header>

          {(facts.length > 0 || details.length > 0) && (
            <section aria-labelledby="facts-h" className="grid gap-2">
              <h2 id="facts-h" className="text-[19px]">Details</h2>
              <dl className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {[...facts, ...details].map(([k, v]) => (
                  <div key={k} className="flex gap-3 border-b border-line py-2.5"><dt className="w-36 shrink-0 text-muted">{k}</dt><dd className="min-w-0 font-semibold long-text">{v}</dd></div>
                ))}
              </dl>
            </section>
          )}

          {horse && <OwnerProof listingId={l.id} mine={Boolean(l.is_mine)} />}

          {horse && (l.sire || l.dam) && (
            <section aria-labelledby="ped-h" className="grid gap-1">
              <h2 id="ped-h" className="text-[19px]">Pedigree</h2>
              <p className="long-text"><span className="text-muted">By </span><span className="font-semibold">{l.sire || "unlisted sire"}</span>
                {l.dam && <><span className="text-muted"> out of </span><span className="font-semibold">{l.dam}</span></>}</p>
              <p className="text-[15px]">
                {pedigreeHref ? <Link href={pedigreeHref} className="underline">See the full pedigree and offspring</Link> : "Pedigree as given by the seller."}
                {l.sire && <> · <Link href={`/sires?q=${encodeURIComponent(l.sire)}`} className="underline">Sire&rsquo;s offspring results</Link></>}
              </p>
            </section>
          )}

          {horse && (
            <p><Link href={`/chat?q=${encodeURIComponent(researchPrompt(l.title, l.sire, l.dam))}`} className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="search" size={20} />Research this horse</Link></p>
          )}

          {l.description && (
            <section aria-labelledby="desc-h" className="grid gap-2">
              <h2 id="desc-h" className="text-[19px]">From the seller</h2>
              <p className="max-w-prose whitespace-pre-line long-text">{l.description}</p>
            </section>
          )}

          {l.video_url && /^https:\/\//.test(l.video_url) && (
            <p><a href={l.video_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="video" />Watch the video (opens the seller&rsquo;s link)</a></p>
          )}

          {horse && <ChipMatch listingId={l.id} animalId={l.animal_id} mine={Boolean(l.is_mine)} />}

          {horse && (
            <section aria-labelledby="rec-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
              <h2 id="rec-h" className="text-[19px]">Pre-purchase information</h2>
              {!l.share_records ? (
                <p className="text-[15px]">The seller hasn&rsquo;t shared this horse&rsquo;s records here. Ask for vet records and X-rays, and have your own vet do a pre-purchase exam.</p>
              ) : records && records.state !== "ok" ? (
                <p className="text-[15px]">Records shared by seller, but they can&rsquo;t be shown {records.state === "missing" ? "here yet" : "right now. Try again in a minute"}. Ask the seller to send copies.</p>
              ) : records && (records.health.length || records.files.length) ? (
                <>
                  <p className="text-[15px] font-semibold">Records shared by seller</p>
                  <ul className="grid gap-1">
                    {records.health.map((h) => <li key={h.id} className="flex flex-wrap gap-x-3 border-b border-line py-2"><span className="font-semibold">{h.title}</span><span className="text-muted">{h.kind}{h.done_on ? ` · ${h.done_on}` : ""}</span></li>)}
                    {records.files.map((x) => <li key={x.id} className="flex flex-wrap gap-x-3 border-b border-line py-2"><Icon name="file" /><span className="font-semibold">{x.title}</span><span className="text-muted">{x.kind ?? "File"} · added {x.added_at.slice(0, 10)}</span></li>)}
                  </ul>
                  <p className="text-[14.5px] text-muted">Listed by the seller from their HorseGPT records. Ask them for copies, and have your own vet do a pre-purchase exam.</p>
                </>
              ) : <p className="text-[15px]">Records shared by seller, but none are on file yet. Ask the seller for vet records and X-rays.</p>}
            </section>
          )}

          <AdMarketFacts ad={l} />
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-2" aria-label={l.is_mine ? "Your ad" : "Contact the seller"}>
          {l.is_mine ? (
            <div className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
              <h2 className="text-[19px]">This is your ad</h2>
              <p className="text-[15px] text-muted num">{l.views.toLocaleString()} views. Questions and offers come to your Messages and My ads.</p>
              <ButtonLink href={`/market/${l.id}/edit`} variant="primary" icon="pencil">Edit the ad</ButtonLink>
              <StatusButtons id={l.id} options={nextStatuses(l.status)} taken={Boolean(own?.hidden_at)} />
              {live && <FeatureForm id={l.id} title={l.title} />}
              <Link href="/market/mine" className="inline-flex min-h-11 items-center font-semibold">Go to My ads and leads</Link>
            </div>
          ) : (
            <div id="contact" className="grid scroll-mt-4 gap-3 rounded-[16px] border border-line bg-card p-4">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[19px]">Interested?</h2>
                  <p className="hidden text-[15px] font-semibold text-muted num lg:block">{priceLabel(l.price_cents, l.price_mode, l.kind)}</p>
                </div>
                <SaveButton id={l.id} saved={Boolean(l.saved)} title={l.title} withLabel />
              </div>
              {live ? <ContactPanel listingId={l.id} title={l.title} horse={horse} threadId={threadId} autoAsk={ask === "1"} offers={offersOn}
                  draft={draftInquiry({ title: l.title, horse, disciplines: l.disciplines })} />
                : <p className="text-[15px]">This ad isn&rsquo;t live, so the seller isn&rsquo;t taking questions on it. <Link href="/market" className="underline">See other ads</Link></p>}
              <p className="text-[14.5px] text-muted">{NO_PAYMENT_NOTE} Never send money before you&rsquo;ve seen the horse or item.</p>
            </div>
          )}

          {!l.is_mine && <AdBuyerPanel ad={l} />}

          <section aria-labelledby="seller-h" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <h2 id="seller-h" className="text-[13px] font-semibold uppercase tracking-wide text-muted">Seller</h2>
            <p className="flex flex-wrap items-center gap-2 text-[18px] font-semibold long-text">
              {l.seller_label || "A member"}
              {verified && <Badge tone="ok"><Icon name="shield" size={14} />Verified page</Badge>}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-[15px]">
              {l.seller_reviews ? <Stars rating={Number(l.seller_rating ?? 0)} /> : null}
              <span className={cx(!l.seller_reviews && "text-muted")}>{ratingLabel(l.seller_rating, l.seller_reviews)}</span>
            </p>
            <div className="flex flex-wrap gap-x-4">
              {sellerHref && <Link href={sellerHref} className="inline-flex min-h-11 items-center font-semibold">Reviews and other ads</Link>}
              {l.seller_profile_slug && <Link href={`/profiles/${l.seller_profile_slug}`} className="inline-flex min-h-11 items-center font-semibold">Their page</Link>}
            </div>
            {!l.is_mine && <ReportSheet kind="listing" id={l.id} what="this ad" compact />}
            {!l.is_mine && l.seller_id && <SellerSafety sellerId={l.seller_id} back={`/market/${l.id}`} />}
          </section>
        </aside>
      </div>
      {!l.is_mine && live && (
        <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-3 border-t border-line bg-card px-4 py-2.5 lg:hidden">
          <p className="min-w-0 flex-1 truncate font-bold num">{priceLabel(l.price_cents, l.price_mode, l.kind)}</p>
          <Link href={`/market/${l.id}?ask=1#contact`} className={buttonClass("primary", "md", "min-h-12")}>Ask seller</Link>
        </div>
      )}
    </article>
  );
}

function Gallery({ photos, title }: { photos: { path: string; url?: string | null }[]; title: string }) {
  if (!photos.length) return <PhotoBox url={null} alt={title} className="aspect-[4/3] rounded-[16px] md:aspect-[16/10]" />;
  return (
    <section aria-label={`Photos (${photos.length})`} className="grid gap-2">
      <ul className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:overflow-visible md:px-0" tabIndex={0} aria-label="Swipe for more photos">
        {photos.map((p, i) => (
          <li key={p.path} className="w-[88%] shrink-0 snap-center md:w-full first:md:w-full [&:not(:first-child)]:md:w-[calc(33.333%-6px)]">
            <PhotoBox url={p.url} alt={`${title}, photo ${i + 1} of ${photos.length}`} priority={i === 0} className="aspect-[4/3] rounded-[16px] md:aspect-[16/10]" sizes="(max-width: 1024px) 90vw, 700px" />
          </li>
        ))}
      </ul>
      {photos.length > 1 && <p className="text-[14.5px] text-muted md:hidden">{photos.length} photos. Swipe to see them all.</p>}
    </section>
  );
}

function Gone() {
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      {back}
      <EmptyState icon="search" title="This ad isn't here anymore" body="It may have sold, have a deal in progress, or been taken down by the seller." action={{ label: "Browse the marketplace", href: "/market" }} />
    </div>
  );
}
