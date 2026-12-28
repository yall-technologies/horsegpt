import Link from "next/link";
import { requireAdmin } from "@features/admin-support/server";
import { supabaseServer } from "@core/supabase/server";
import { getTz } from "@core/config/tz";
import { loadRows } from "@core/data/safe";
import { EmptyState, PageHeader } from "@core/ui";
import { isOpenOrder } from "../domain/dna-order";
import { loadDnaOrders } from "../services/load-dna-orders";
import { loadDnaPrices } from "../services/load-dna-prices";
import { paperRules } from "../services/paper-rules";
import { AdminDnaOrder } from "./admin-dna-order";
import { AdminDnaPrices } from "./admin-dna-prices";

/** Staff's list of DNA tests and the price list. */
export async function AdminDna() {
  await requireAdmin();
  const [orders, prices, rules, sb, tz] = await Promise.all([loadDnaOrders(), loadDnaPrices(), paperRules(), supabaseServer(), getTz()]);
  const horses = await loadRows<{ id: string; name: string }>(sb.from("animals").select("id,name").in("id", [...new Set(orders.rows.map((o) => o.animal_id))]));
  const sorted = [...orders.rows].sort((a, b) => Number(isOpenOrder(b)) - Number(isOpenOrder(a)));
  return (
    <div className="grid gap-8">
      <div className="grid gap-3"><PageHeader title="DNA tests" sub="Tests members asked for, and what each lab costs. Nothing is charged in the app." />
        <p className="notice">{rules.orders ? "Asking for a test is on." : "Asking for a test is off."} <Link href="/admin/settings" className="inline-flex min-h-12 items-center font-semibold underline">Change it in Settings</Link></p></div>
      <section aria-labelledby="dna-orders" className="grid gap-3"><h2 id="dna-orders">Tests</h2>
        {(orders.state !== "ok" || horses.state !== "ok") && <p role="alert" className="error-box">The tests didn&rsquo;t all load. Reload the page to try again.</p>}
        {orders.state === "ok" && !sorted.length ? <EmptyState icon="check" title="No tests yet" body="Tests show here when a member asks for one." />
          : <ul className="grid gap-3">{sorted.map((o) => <AdminDnaOrder key={o.id} tz={tz} order={o} horse={horses.rows.find((h) => h.id === o.animal_id)?.name ?? "Private horse"} lab={prices.rows.find((p) => p.lab_key === o.lab_key)?.lab_label ?? o.lab_key} />)}</ul>}
      </section>
      <section aria-labelledby="dna-labs" className="grid gap-3"><h2 id="dna-labs">Price list</h2>
        {prices.state !== "ok" ? <p role="alert" className="error-box">The price list didn&rsquo;t load. Reload the page to try again.</p> : <AdminDnaPrices prices={prices.rows} />}
      </section>
    </div>
  );
}
