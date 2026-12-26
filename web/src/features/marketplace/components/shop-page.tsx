import "server-only";
import { Badge, EmptyState, Photo } from "@core/ui";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed, Notice } from "@/components/market/bits";
import { usd } from "@/lib/market/core";
import { getShop, shopProducts, signedPhotos } from "../data/shop-read";
import { isUuid } from "../domain/form";
import { BasketLink } from "./basket-link";
import { Box, Section } from "./section";
import { ShopCards, ShopFrame, ShopsOff } from "./shop-bits";

const Words = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Box><h3 className="text-[16px]">{title}</h3><div className="whitespace-pre-line text-[15.5px] long-text">{children}</div></Box>
);

export async function ShopPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const { id } = await params;
  const { shop, failed } = isUuid(id) ? await getShop(id) : { shop: null, failed: false };
  if (!shop) {
    return (
      <ShopFrame title="Shop">
        {failed ? <Failed what="this shop" href={`/shop/${id}`} />
          : <EmptyState icon="farm" title="This shop isn't open right now" body="It may be closed for a while, or gone." action={{ label: "See other shops", href: "/shop" }} />}
      </ShopFrame>
    );
  }
  const me = (await db()).userId ?? "guest";
  const [products, logo] = await Promise.all([shopProducts(shop.id), signedPhotos(shop.logo_path ? [shop.logo_path] : [])]);
  return (
    <ShopFrame title={shop.name} action={<BasketLink member={me} shop={shop.id} />}>
      {!shop.open && <Notice tone="gold">This shop is closed right now. Orders can&rsquo;t be placed.</Notice>}
      {logo[0]?.url && <Photo src={logo[0].url} alt="" className="h-24 w-24 rounded-[16px] border border-line object-cover" />}
      {shop.about && <p className="max-w-prose whitespace-pre-line long-text">{shop.about}</p>}
      <Section id="how" title="How it works">
        <div className="grid gap-3 md:grid-cols-2">
          {shop.pickup && <Words title="Pickup">{shop.pickup_note ?? "The shop tells you where and when."}</Words>}
          <Words title="Shipping">
            {!shop.ships ? "This shop doesn't ship." : shop.ship_cents === 0 ? "Shipping is free." : <><span>Shipping costs</span> {usd(shop.ship_cents)}</>}
            {shop.ships && shop.free_ship_cents && <p><span>Free on orders from</span> {usd(shop.free_ship_cents)}</p>}
          </Words>
          <Words title="Paying">{shop.how_to_pay ?? "You pay the shop directly. Ask them how."}</Words>
          <Words title="Returns">{shop.returns_note ?? "Ask the shop before you order."}</Words>
        </div>
      </Section>
      <Section id="products" title="Products">
        {products.failed ? <Failed what="the products" href={`/shop/${shop.id}`} />
          : !products.rows.length ? <p><Badge>Nothing on sale yet</Badge></p>
          : <ShopCards label="Products" items={products.rows.map((p) => {
              const prices = p.shop_variants.map((v) => v.price_cents);
              return { id: p.id, title: p.title, photo_url: p.photo_url, low: Math.min(...prices), high: Math.max(...prices), soldOut: p.shop_variants.length > 0 && p.shop_variants.every((v) => v.stock === 0) };
            })} />}
      </Section>
    </ShopFrame>
  );
}
