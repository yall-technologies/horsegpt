import "server-only";
import Link from "next/link";
import { EmptyState } from "@core/ui";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed } from "@/components/market/bits";
import { getShop, iAmUnder18 } from "../data/shop-read";
import { basketStore } from "../data/store-read";
import { isUuid } from "../domain/form";
import { BasketView } from "./basket-view";
import { linkClass } from "./section";
import { ShopFrame, ShopsOff } from "./shop-bits";

export async function BasketPage({ searchParams }: { searchParams: Promise<{ shop?: string }> }) {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const id = (await searchParams).shop;
  const { shop, failed } = isUuid(id) ? await getShop(id) : { shop: null, failed: false };
  if (!shop) {
    return (
      <ShopFrame title="Basket">
        {failed ? <Failed what="your basket" href={`/shop/basket?shop=${id}`} />
          : <EmptyState icon="farm" title="No basket to show" body="Open a shop and add something first. A shop that has closed can't take orders." action={{ label: "See shops", href: "/shop" }} />}
      </ShopFrame>
    );
  }
  const me = (await db()).userId ?? "guest";
  const [minor, card, store] = await Promise.all([iAmUnder18(), readLiveFlag("market_card_pay"), basketStore(shop.id)]);
  return (
    <ShopFrame title="Basket" sub={<Link href={`/shop/${shop.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>{shop.name}</Link>}>
      <BasketView member={me} shop={{ id: shop.id, open: shop.open, pickup: shop.pickup, ships: shop.ships, pickupNote: shop.pickup_note, howToPay: shop.how_to_pay }} minor={minor} card={card} store={store} />
    </ShopFrame>
  );
}
