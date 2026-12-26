import "server-only";
import Link from "next/link";
import { EmptyState, Photo } from "@core/ui";
import { liveNumbers } from "@core/policy/live";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Failed, Notice } from "@/components/market/bits";
import { getProduct, getShop, myShop, reminderDays, shopOrders } from "../data/shop-read";
import { isUuid } from "../domain/form";
import { linkClass } from "./section";
import { AddToBasket } from "./shop-add";
import { ShopFrame, ShopsOff, VariantList } from "./shop-bits";
import { ReorderForm } from "./shop-reorder";

export async function ShopProductPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await readLiveFlag("market_shops"))) return <ShopsOff />;
  const { id } = await params;
  const { product, photos, failed } = isUuid(id) ? await getProduct(id) : { product: null, photos: [], failed: false };
  const shop = product ? (await getShop(product.shop_id)).shop : null;
  if (!product || !shop) {
    return (
      <ShopFrame title="Product">
        {failed ? <Failed what="this product" href={`/shop/product/${id}`} />
          : <EmptyState icon="farm" title="This isn't sold any more" body="The shop may have taken it down or closed for a while." action={{ label: "See other products", href: "/shop" }} />}
      </ShopFrame>
    );
  }
  const me = (await db()).userId ?? "guest";
  const [mine, days, orders, limits] = await Promise.all([myShop(), reminderDays(product.id), shopOrders(null), liveNumbers(["shop_low_stock"])]);
  const own = mine.shop?.id === shop.id;
  const bought = orders.rows.some((o) => o.status !== "cancelled" && o.lines.some((l) => l.product_id === product.id));
  return (
    <ShopFrame title={product.title} sub={<Link href={`/shop/${shop.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>{shop.name}</Link>}>
      {product.status !== "live" && <Notice tone="gold">Only you can see this. It isn&rsquo;t on sale.</Notice>}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {photos.length > 0 && (
          <ul aria-label="Photos" className="grid min-w-0 gap-2">
            {photos.map((url, i) => <li key={url}><Photo src={url} alt={i === 0 ? product.title : ""} className="h-auto w-full rounded-[16px] border border-line object-cover" /></li>)}
          </ul>
        )}
        <div className="grid min-w-0 content-start gap-4">
          {own ? <><VariantList variants={product.shop_variants} /><p><Link href={`/shop/manage?product=${product.id}`} className={linkClass}>This is in your shop. Change it</Link></p></>
            : <AddToBasket member={me} shop={shop.id} variants={product.shop_variants} optionsName={product.options_name} low={limits.shop_low_stock} open={shop.open} />}
          {product.body && <p className="max-w-prose whitespace-pre-line long-text">{product.body}</p>}
          {!own && (bought || days !== null) && <ReorderForm product={product.id} days={days} />}
        </div>
      </div>
    </ShopFrame>
  );
}
