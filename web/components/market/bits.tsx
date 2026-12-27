import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, EmptyState, Icon, Tabs, cx } from "@core/ui";
import { factsLine, placeLine, priceLabel, SECTION_LABEL, sectionOf, usd, type Kind } from "@/lib/market/core";
import { SaveButton } from "./save-button";
import { TabInSight } from "./tab-in-sight";

// Small pieces shared by the marketplace screens.

export type MarketTab = "browse" | "saved" | "offers" | "mine" | "wanted" | "shops" | "new";
export function MarketNav({ current }: { current: MarketTab }) {
  return (
    <TabInSight current={current}>
      <Tabs label="Marketplace" current={current} items={[
        { key: "browse", label: "Browse", href: "/market" },
        { key: "saved", label: "Saved", href: "/market/saved" },
        { key: "offers", label: "Offers and deals", href: "/market/offers" },
        { key: "mine", label: "My ads", href: "/market/mine" },
        { key: "wanted", label: "Wanted", href: "/market/wanted" },
        { key: "shops", label: "Shops", href: "/shop" },
        { key: "new", label: "Post an ad", href: "/market/new" },
      ]} />
    </TabInSight>
  );
}

export function Failed({ what, href }: { what: string; href: string }) {
  return (
    <div role="alert" className="grid gap-2 rounded-[16px] border border-[#E7B8B1] bg-error-soft p-4 md:p-5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="alert" className="text-error" />We couldn&rsquo;t load {what}.</p>
      <p>It may be a weak signal or a problem on our side. Nothing you saved was lost.</p>
      <Link href={href} className="inline-flex min-h-12 items-center gap-2 justify-self-start font-semibold"><Icon name="retry" size={18} />Try again</Link>
    </div>
  );
}

export function NotOn({ what, action }: { what: string; action?: { label: string; href: string } }) {
  return <EmptyState icon="farm" title={`${what} isn't switched on yet`} body="It's being set up now. Nothing you do here is lost, and it opens here as soon as it's ready." action={action} />;
}

export function PhotoBox({ url, alt, className, sizes = "(max-width: 768px) 100vw, 360px", priority }: { url: string | null | undefined; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  return (
    <div className={cx("relative overflow-hidden bg-soft", className)}>
      {url ? <Image src={url} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
        : <span className="absolute inset-0 grid place-items-center text-muted"><Icon name="photo" size={32} /><span className="sr-only">No photo yet</span></span>}
    </div>
  );
}

export type CardData = {
  id: string; kind: Kind; title: string; price_cents: number | null; price_mode: string | null; breed: string | null; sex: string | null;
  foal_year: number | null; city: string | null; state: string | null; featured: boolean; saved: boolean; photo_url?: string | null; seller_label?: string;
  category?: string | null; was_cents?: number | null; sold_at?: string | null; has_video?: boolean; miles?: number | null;
};

const soldOn = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

// One ad in a results grid: photo, title, price, facts, place. The heart saves it without leaving the page.
export function ListingCard({ c, compact }: { c: CardData; compact?: boolean }) {
  const facts = factsLine(c);
  const place = placeLine(c);
  const sold = Boolean(c.sold_at);
  const price = sold && c.price_cents == null && c.price_mode !== "free" ? "Price not shown" : priceLabel(c.price_cents, sold ? "fixed" : c.price_mode, sold ? undefined : c.kind);
  const was = !sold && c.was_cents != null && c.price_cents != null && c.was_cents > c.price_cents ? usd(c.was_cents) : null;
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-[16px] border border-line bg-card">
      <PhotoBox url={c.photo_url} alt={c.title} className={compact ? "aspect-[16/10]" : "aspect-[4/3]"} sizes={compact ? "250px" : undefined} />
      {c.featured && <span className="absolute left-3 top-3"><Badge tone="gold">Featured</Badge></span>}
      <div className="absolute right-2 top-2 z-10"><SaveButton id={c.id} saved={c.saved} title={c.title} floating /></div>
      <div className="grid flex-1 content-start gap-1 p-3.5 md:p-4">
        <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{SECTION_LABEL[sectionOf(c.kind, c.category)] ?? "Ad"}</p>
        <h3 className="text-[17px] leading-snug long-text">
          <Link href={`/market/${c.id}`} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline">{c.title}</Link>
        </h3>
        <p className="flex flex-wrap items-baseline gap-x-2 text-[17px] font-bold num">
          <span>{price}</span>
          {was && <span className="text-[15px] font-normal text-muted"><span className="sr-only">was</span> <s>{was}</s></span>}
        </p>
        {c.sold_at && <p className="flex flex-wrap gap-x-1 text-[15px] font-semibold"><span>Sold</span><span>{soldOn(c.sold_at)}</span></p>}
        {facts && <p className="text-[15px] text-muted">{facts}</p>}
        {place && <p className="flex items-center gap-1 text-[15px] text-muted"><Icon name="pin" size={16} />{place}</p>}
        {c.miles != null && <p className="flex gap-x-1 text-[15px] text-muted num"><span>{c.miles}</span><span>{c.miles === 1 ? "mile away" : "miles away"}</span></p>}
        {c.has_video && <p className="flex items-center gap-1 text-[15px] text-muted"><Icon name="video" size={16} />Video</p>}
      </div>
    </article>
  );
}

export function CardGrid({ children, label }: { children: ReactNode; label: string }) {
  return <ul aria-label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{children}</ul>;
}

export function Stars({ rating, size = 18 }: { rating: number; size?: number }) {
  const r = Math.round(rating);
  return (
    <span className="inline-flex items-center gap-0.5 text-gold-ink" aria-label={`${rating.toFixed(1)} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={i <= r ? "currentColor" : "none"} stroke="currentColor" strokeWidth={1.6}>
          <path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  );
}

export function Notice({ children, tone = "ok" }: { children: ReactNode; tone?: "ok" | "gold" }) {
  return (
    <p role="status" className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2.5 font-semibold",
      tone === "ok" ? "border-[#B9D8BF] bg-ok-soft" : "border-gold-line bg-gold-soft")}>
      <Icon name="check" className={cx("mt-0.5 shrink-0", tone === "ok" ? "text-ok" : "text-gold-ink")} />{children}
    </p>
  );
}
