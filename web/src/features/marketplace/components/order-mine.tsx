import "server-only";
import Link from "next/link";
import { EmptyState } from "@core/ui";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed } from "@/components/market/bits";
import { SureForm } from "@core/ui/sure-form";
import { cancelAccountOrder } from "../actions/account-order-cancel";
import { getShop, shopOrders } from "../data/shop-read";
import { onAccount } from "../domain/order-words";
import { OrderCard } from "./order-card";
import { linkClass } from "./section";
import { ShopFrame, ShopsOff } from "./shop-bits";

export async function MyShopOrdersPage() {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const orders = await shopOrders(null);
  const owing = orders.rows.filter((o) => !o.paid && o.pay_how === "direct" && o.status !== "cancelled" && o.status !== "waiting_parent");
  const shops = await Promise.all([...new Set(owing.map((o) => o.shop_id))].map((id) => getShop(id)));
  const how = new Map(shops.flatMap((s) => (s.shop?.how_to_pay ? [[s.shop.id, s.shop.how_to_pay] as const] : [])));
  return (
    <ShopFrame title="My orders" sub="What you ordered from shops.">
      {orders.failed ? <Failed what="your orders" href="/shop/orders" />
        : !orders.rows.length ? <EmptyState icon="farm" title="No orders yet" body="Orders you place in a shop show here." action={{ label: "See shops", href: "/shop" }} />
        : (
          <ul aria-label="Your orders" className="grid gap-3">
            {orders.rows.map((o) => (
              <OrderCard key={o.id} o={o} side="buyer" title={<Link href={`/shop/${o.shop_id}`} className={linkClass}>{o.shop_name}</Link>}>
                {!o.paid && how.has(o.shop_id) && owing.includes(o) && <p className="whitespace-pre-line text-[15px] long-text"><span className="font-semibold">How to pay:</span> {how.get(o.shop_id)}</p>}
                {o.deal_id && <p><Link href={`/market/deals/${o.deal_id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Payment, finishing and problems</Link></p>}
                {onAccount(o) && !o.deal_id && o.kind === "online" && o.status === "new" && <SureForm action={cancelAccountOrder} hidden={{ order: o.id }} label="Call it off" sure="Tap again to call it off" />}
              </OrderCard>
            ))}
          </ul>
        )}
    </ShopFrame>
  );
}
