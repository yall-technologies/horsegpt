import "server-only";
import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { MoreBox } from "@core/ui/more-box";
import { iAmUnder18 } from "@features/marketplace/server";
import { barnLinks, myAccount, pickedStore } from "../data/mine";
import { sizes, zones } from "../data/store";
import { lowItems, type LowItem } from "../domain/low-stock";
import { CARD, linkClass, NotLoaded, Part } from "./counter-frame";
import { LinkForm, LowOrder } from "./low-order";

/** On the barn's stock page: when something runs low, an order to the member's store that they tap to send. */
export async function LowFeed({ items }: { items: LowItem[] }) {
  if (!items.length || !(await Promise.all([readLiveFlag("app_countertop"), readLiveFlag("store_low_stock"), readLiveFlag("store_member_orders")])).every(Boolean)) return null;
  const { store, failed, userId } = await pickedStore(), low = lowItems(items);
  if (!userId) return null;
  if (failed) return <NotLoaded what="Your store" />;
  if (!store) return low.length ? <p className={CARD}><span>Running low? Pick your feed store and we can get an order ready for you.</span> <Link href="/my-store" className={linkClass}>Pick my store</Link></p> : null;
  const [links, goods, areas, { account }, minor, deliver] = await Promise.all([barnLinks(), sizes(store.id), zones(store.id), myAccount(store.id), iAmUnder18(), readLiveFlag("store_deliveries")]);
  if (links.failed || goods.failed || areas.failed) return <NotLoaded what="What your store sells" />;
  const sold = new Map(goods.rows.map((s) => [s.variant, s])), tied = new Map(links.rows.map((l) => [l.item_id, l]));
  const ready = new Map<string, { variant: string; qty: number; title: string; item: string }>();
  for (const i of low) {
    const l = tied.get(i.id), s = l && sold.get(l.variant_id);
    if (!l || !s) continue;
    const had = ready.get(s.variant);
    ready.set(s.variant, { variant: s.variant, title: s.title, qty: (had?.qty ?? 0) + l.qty, item: had ? `${had.item}, ${i.name}` : i.name });
  }
  const lines = [...ready.values()], loose = low.filter((i) => !sold.has(tied.get(i.id)?.variant_id ?? "")).length;
  return (
    <div className="my-4 grid gap-3">
      <Part id="store" title="From my store" sub={<Link href="/my-store" className={linkClass} data-no-translate>{store.name}</Link>}>
        {lines.length > 0 && (store.open ? <div className={CARD}><h3 className="text-[17px]">Running low. Order more?</h3><LowOrder key={lines.map((l) => l.variant + l.qty).join()} shop={store.id} lines={lines} areas={deliver ? areas.rows : []} pickup={store.pickup} account={Boolean(account && !account.closed && !minor)} /></div> : <p>Something is running low, but your store is closed to orders right now.</p>)}
        {loose > 0 && <p><span>Running low and not matched to a product yet:</span> <span className="num">{loose}</span></p>}
        <MoreBox title="Match my stock to what the store sells">
          <p className="pb-3 text-[15px] text-muted">When a matched line runs low, an order is ready here for you to send.</p>
          <ul className="grid gap-4">{items.map((i) => { const l = tied.get(i.id); return <li key={`${i.id}-${l?.variant_id ?? ""}`}><LinkForm item={i.id} name={i.name} sizes={goods.rows} variant={l && sold.has(l.variant_id) ? l.variant_id : ""} qty={l?.qty ?? 1} /></li>; })}</ul>
        </MoreBox>
      </Part>
    </div>
  );
}
