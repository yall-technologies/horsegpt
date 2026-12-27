import "server-only";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState } from "@core/ui";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed, Notice } from "@/components/market/bits";
import { usd } from "@/lib/market/core";
import { categories, iAmUnder18, myBusinessPages, myShop, shopCodes, shopNumbers, shopOrders, shopProducts, signedPhotos } from "../data/shop-read";
import { hasCounter, productKinds } from "../data/store-read";
import type { Shop, ShopOrder } from "../domain/shop-types";
import { OrderCard } from "./order-card";
import { MoveOrder } from "./order-move";
import { Box, linkClass, Section } from "./section";
import { ShopFrame, ShopsOff } from "./shop-bits";
import { Codes } from "./shop-code-form";
import { ShopForm } from "./shop-form";
import { ProductForm } from "./shop-product-form";
import { StockForm } from "./shop-stock-form";

const SPANS = { week: { days: 7, label: "7 days" }, month: { days: 30, label: "30 days" }, year: { days: 365, label: "A year" } } as const;
type Query = { product?: string; saved?: string; span?: string };
type Products = Awaited<ReturnType<typeof shopProducts>>["rows"];

function ToDo({ orders }: { orders: ShopOrder[] }) {
  const open = orders.filter((o) => o.kind === "online" && o.status !== "done" && o.status !== "cancelled");
  const past = orders.filter((o) => o.kind === "online" && !open.includes(o));
  const card = (o: ShopOrder) => (
    <OrderCard key={o.id} o={o} side="shop" title={o.buyer ?? "A member"}>
      {o.status !== "done" && o.status !== "cancelled" && <MoveOrder order={o.id} pickup={o.pickup} moved={o.status !== "new"} carrier={o.carrier} tracking={o.tracking} />}
      {o.deal_id && <p><Link href={`/market/deals/${o.deal_id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Take payment, finish or call off</Link></p>}
    </OrderCard>
  );
  return (
    <Section id="orders" title="Orders to do">
      {open.length ? <ul aria-label="Orders to do" className="grid gap-3">{open.map(card)}</ul> : <Box><p>No orders waiting.</p></Box>}
      {past.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Finished and called off</summary>
          <ul className="grid gap-3">{past.map(card)}</ul>
        </details>
      )}
    </Section>
  );
}

async function Numbers({ shop, span, products }: { shop: string; span: keyof typeof SPANS; products: Products }) {
  const [numbers, limits] = await Promise.all([shopNumbers(shop, SPANS[span].days), liveNumbers(["shop_low_stock"])]);
  const n = numbers.rows[0];
  const low = products.flatMap((p) => p.shop_variants.filter((v) => v.stock !== null && v.stock <= limits.shop_low_stock).map((v) => ({ id: v.id, title: v.label ? `${p.title} (${v.label})` : p.title, stock: v.stock })));
  return (
    <Section id="numbers" title="Numbers">
      <nav aria-label="How far back" className="flex flex-wrap gap-4">
        {Object.entries(SPANS).map(([k, s]) => <Link key={k} href={`/shop/manage?span=${k}#numbers`} aria-current={k === span ? "page" : undefined} className={`${linkClass} inline-flex min-h-11 items-center ${k === span ? "text-ink no-underline" : ""}`}>{s.label}</Link>)}
      </nav>
      {numbers.failed || !n ? <Failed what="your numbers" href="/shop/manage" /> : (
        <Box>
          <dl className="grid grid-cols-2 gap-3">
            {([["Online, paid", usd(Number(n.online_cents))], ["At the booth", usd(Number(n.booth_cents))], ["Sales", String(n.orders)], ["New orders", String(n.to_do)]] as const).map(([label, value]) => (
              <div key={label}><dt className="text-[14.5px] text-muted">{label}</dt><dd className="text-[20px] font-bold num">{value}</dd></div>
            ))}
          </dl>
          {n.best.length > 0 && <><h3 className="text-[16px]">Best sellers</h3><ul>{n.best.map((b) => <li key={b.title} className="flex justify-between gap-3"><span className="min-w-0 long-text">{b.title}</span><span className="num">{b.qty}</span></li>)}</ul></>}
        </Box>
      )}
      {low.length > 0 && <Box><h3 className="text-[16px]">Running low</h3><ul>{low.map((v) => <li key={v.id} className="flex justify-between gap-3"><span className="min-w-0 long-text">{v.title}</span><span><span>Left:</span> <span className="num">{v.stock}</span></span></li>)}</ul></Box>}
    </Section>
  );
}

function ProductList({ products }: { products: Products }) {
  return (
    <Section id="products" title="Products">
      <div><ButtonLink href="/shop/manage?product=new" variant="primary" icon="plus">Add a product</ButtonLink></div>
      {!products.length ? <Box><p>Nothing in the shop yet.</p></Box> : (
        <ul aria-label="Your products" className="grid gap-3">
          {products.map((p) => (
            <li key={p.id} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={p.status === "live" ? "ok" : "neutral"}>{p.status === "live" ? "On sale" : "Only you can see it"}</Badge>
                {p.shop_variants.every((v) => v.stock === 0) && <Badge tone="warn">Sold out</Badge>}
              </div>
              <h3 className="text-[17px] long-text">{p.title}</h3>
              {p.shop_variants.map((v) => (
                <div key={v.id} className="flex flex-wrap items-end gap-3">
                  <span className="num font-semibold">{usd(v.price_cents)}</span>
                  <StockForm variant={v.id} label={v.label || p.title} stock={v.stock} />
                </div>
              ))}
              <p><Link href={`/shop/manage?product=${p.id}`} aria-label={`Change ${p.title}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Change</Link></p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

async function ShopSettings({ userId, shop }: { userId: string; shop: Shop | null }) {
  const [pages, logo] = await Promise.all([myBusinessPages(), signedPhotos(shop?.logo_path ? [shop.logo_path] : [])]);
  return <Box><ShopForm userId={userId} shop={shop} pages={pages} logo={logo[0]?.url ?? null} /></Box>;
}

export async function ShopManagePage({ searchParams }: { searchParams: Promise<Query> }) {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const sp = await searchParams;
  const { shop, failed, userId } = await myShop();
  if (!userId) return <ShopFrame title="My shop"><EmptyState icon="farm" title="Sign in to open your shop" action={{ label: "Sign in", href: "/signin" }} /></ShopFrame>;
  if (failed) return <ShopFrame title="My shop"><Failed what="your shop" href="/shop/manage" /></ShopFrame>;
  if (!shop) {
    return (
      <ShopFrame title="Open a shop" sub="Sell tack, feed, gear and more. Buyers pay you directly.">
        {(await iAmUnder18()) ? <Box><p>A parent or guardian opens a shop from their own account.</p></Box> : <ShopSettings userId={userId} shop={null} />}
      </ShopFrame>
    );
  }
  const products = await shopProducts(shop.id, true);
  if (sp.product) {
    const product = products.rows.find((p) => p.id === sp.product) ?? null;
    const [photos, cats, kinds] = await Promise.all([signedPhotos(product?.photos.map((p) => p.path) ?? []), categories(), productKinds()]);
    return (
      <ShopFrame title={product ? "Change a product" : "Add a product"} sub={<Link href="/shop/manage" className={`${linkClass} inline-flex min-h-11 items-center`}>Back to my shop</Link>}>
        {products.failed ? <Failed what="your products" href="/shop/manage" />
          : <ProductForm key={product?.id ?? "new"} userId={userId} shop={shop.id} product={product} photos={photos} categories={[...new Set([...kinds, ...cats])]} />}
      </ShopFrame>
    );
  }
  const [orders, codes, tz] = await Promise.all([shopOrders(shop.id), shopCodes(shop.id), getTz()]);
  const span = sp.span === "week" || sp.span === "year" ? sp.span : "month";
  const [booth, counter, counterOn] = await Promise.all([readLiveFlag("market_booth"), hasCounter(shop.id), readLiveFlag("app_countertop")]);
  return (
    <ShopFrame title={shop.name} sub={<Link href={`/shop/${shop.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>See it as a buyer does</Link>}
      action={counter ? <ButtonLink href="/counter">Open the counter</ButtonLink> : booth ? <ButtonLink href="/pos">Booth sales</ButtonLink> : undefined}>
      {sp.saved === "product" && <Notice>Product saved.</Notice>}
      {!shop.open && <Notice tone="gold">Your shop is closed to orders. Turn it on under shop details.</Notice>}
      {counter ? <Section id="orders" title="Orders to do"><Box><p><Link href="/counter/orders" className={`${linkClass} inline-flex min-h-11 items-center`}>Your orders are on the counter</Link></p></Box></Section>
        : orders.failed ? <Failed what="your orders" href="/shop/manage" /> : <ToDo orders={orders.rows} />}
      {!counter && counterOn && <Box><p><span>Run a feed or tack store?</span> <Link href="/counter/setup" className={`${linkClass} inline-flex min-h-11 items-center`}>Add sales tax, house accounts and deliveries</Link></p></Box>}
      <Numbers shop={shop.id} span={span} products={products.rows} />
      {products.failed ? <Failed what="your products" href="/shop/manage" /> : <ProductList products={products.rows} />}
      <Section id="codes" title="Discount codes"><Codes shop={shop.id} codes={codes} tz={tz} /></Section>
      <Section id="details" title="Shop details"><ShopSettings userId={userId} shop={shop} /></Section>
    </ShopFrame>
  );
}
