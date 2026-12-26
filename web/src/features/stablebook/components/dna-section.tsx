import Link from "next/link";
import type { Loaded } from "@core/data/safe";
import { dollars, isOpenOrder, type DnaOrder, type DnaPrice } from "../domain/dna-order";
import { DnaAsk } from "./dna-forms";
import { DnaOrderCard } from "./dna-order-card";

type Props = { animalId: string; orders: Loaded<DnaOrder>; prices: Loaded<DnaPrice>; on: boolean; parents: boolean; pedigree: string; today: string; tz: string };

/** DNA parentage tests asked for in the app. Shown while asking is on, or when this member already has one. */
export function DnaSection({ animalId, orders, prices, on, parents, pedigree, today, tz }: Props) {
  if (!on && orders.state === "ok" && !orders.rows.length) return null;
  const labs = prices.rows.filter((p) => p.status === "active").map((p) => ({ key: p.lab_key, words: `${p.lab_label}, ${dollars(p.price_cents)}` }));
  return (
    <section aria-labelledby="dna-test" className="grid gap-3"><h2 id="dna-test">DNA parentage test</h2>
      {(orders.state !== "ok" || prices.state !== "ok") && <p role="alert" className="error-box">The DNA tests didn&rsquo;t load. Reload the page to try again.</p>}
      {orders.rows.length > 0 && <ul className="grid gap-3">{orders.rows.map((o) => <DnaOrderCard key={o.id} order={o} lab={prices.rows.find((p) => p.lab_key === o.lab_key)?.lab_label ?? o.lab_key} today={today} tz={tz} pedigree={pedigree} />)}</ul>}
      {on && orders.state === "ok" && prices.state === "ok" && !orders.rows.some(isOpenOrder) && (
        !parents ? <p>A test needs the sire and the dam filled in. <Link href={pedigree} className="inline-flex min-h-12 items-center font-semibold underline">Add them on the pedigree page</Link></p>
          : labs.length ? <DnaAsk animalId={animalId} labs={labs} /> : <p>No lab is on the list yet.</p>
      )}
    </section>
  );
}
