import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, EmptyState, PageHeader } from "@core/ui";
import { MarketNav, PhotoBox } from "@/components/market/bits";
import { usd } from "@/lib/market/core";
import type { Variant } from "../domain/shop-types";
import { linkClass } from "./section";

/** Every shop screen: title, the Marketplace tabs and the two links to my own things. */
export function ShopFrame({ title, sub, action, children }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[900px] grid-cols-[minmax(0,1fr)] content-start gap-4">
      <div>
        <PageHeader title={title} sub={sub} action={action} />
        <MarketNav current="shops" />
        <p className="flex flex-wrap gap-x-5">
          <Link href="/shop/orders" className={`${linkClass} inline-flex min-h-11 items-center`}>My orders</Link>
          <Link href="/shop/manage" className={`${linkClass} inline-flex min-h-11 items-center`}>My shop</Link>
        </p>
      </div>
      {children}
    </div>
  );
}

export const ShopsOff = () => (
  <ShopFrame title="Shops">
    <EmptyState icon="farm" title="Shops aren't switched on right now" body="Nothing was lost. Shops and orders show here again when they're switched back on." action={{ label: "Browse the marketplace", href: "/market" }} />
  </ShopFrame>
);

export const Price = ({ low, high }: { low: number; high: number }) => (
  <span className="num">{usd(low)}{high > low && <> <span>to</span> {usd(high)}</>}</span>
);

export type ShopCardData = { id: string; title: string; photo_url: string | null; low: number; high: number; soldOut: boolean; shopName?: string };

export function ShopCards({ items, label }: { items: ShopCardData[]; label: string }) {
  return (
    <ul aria-label={label} className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {items.map((p) => (
        <li key={p.id} className="relative flex min-w-0 flex-col overflow-hidden rounded-[16px] border border-line bg-card">
          <PhotoBox url={p.photo_url} alt={p.title} className="aspect-square" sizes="(max-width: 768px) 50vw, 300px" />
          <div className="grid gap-1 p-3">
            <h3 className="text-[16px] leading-snug long-text">
              <Link href={`/shop/product/${p.id}`} className="text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline">{p.title}</Link>
            </h3>
            <p className="text-[16px] font-bold"><Price low={p.low} high={p.high} /></p>
            {p.soldOut && <p><Badge tone="warn">Sold out</Badge></p>}
            {p.shopName && <p className="text-[14.5px] text-muted long-text">{p.shopName}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** What the shop's owner sees on their own product, where a buyer has the "Add to basket" form. */
export const VariantList = ({ variants }: { variants: Variant[] }) => (
  <ul aria-label="Prices and stock" className="grid gap-1">
    {variants.map((v) => (
      <li key={v.id} className="flex flex-wrap items-baseline gap-x-3">
        {v.label && <span className="long-text">{v.label}</span>}
        <span className="text-[20px] font-bold num">{usd(v.price_cents)}</span>
        {v.stock !== null && <span className="text-[15px] text-muted"><span>Left:</span> <span className="num">{v.stock}</span></span>}
      </li>
    ))}
  </ul>
);
