import "server-only";
import Link from "next/link";
import { isUuid } from "@core/forms/read";
import { readLiveFlag } from "@core/policy/live-flag";
import { getShop } from "@features/marketplace/server";
import { isStore, members, pickedStore } from "../data/mine";
import { CARD, linkClass, NotLoaded, Part } from "./counter-frame";
import { PickStore } from "./pick-store";

/** On a store's own page: who it serves, and the button that makes it yours. Empty for a shop that doesn't use CounterTop. */
export async function StoreMembers({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) || !(await readLiveFlag("app_countertop")) || !(await isStore(id))) return null;
  const [people, mine, { shop }] = await Promise.all([members(id), pickedStore(), getShop(id)]);
  if (!shop || !mine.userId) return null;
  const own = shop.owner_id === mine.userId, picked = mine.store?.id === id, total = Number(people.rows[0]?.total ?? 0);
  return (
    <div className="mx-auto mt-5 grid w-full min-w-0 max-w-[1000px] gap-5">
      <Part id="members" title="People who shop here">
        {people.failed ? <NotLoaded what="The people who shop here" />
          : total ? <ul aria-label="People who shop here" className="flex flex-wrap gap-2">{people.rows.map((p) => <li key={p.user_id} className="rounded-full border border-line bg-card px-3 py-1 long-text" data-no-translate>{p.name}</li>)}</ul>
          : <p className="text-muted">Nobody is listed yet.</p>}
        {total > people.rows.length && <p className="text-[15px] text-muted"><span>In all:</span> <span className="num">{total}</span></p>}
        {!own && (picked
          ? <p><span className="font-semibold">This is your store.</span> <Link href="/my-store" className={linkClass}>Open my store</Link></p>
          : <div className={CARD}><p>Pick it as your store to send repeat orders and see what you owe.</p><PickStore shop={id} shown submit="Make this my store" /></div>)}
      </Part>
    </div>
  );
}
