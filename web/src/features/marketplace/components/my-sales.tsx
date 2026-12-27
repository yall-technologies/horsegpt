import "server-only";
import Link from "next/link";
import { Card } from "@core/ui";
import { usd } from "@/lib/market/money";
import { dealLine } from "../domain/deal-state";
import { isPayStep, saleSteps } from "../domain/order-release";
import { readDeals } from "../services/deal-read";
import { loadSaleRules } from "../services/sale-rules";
import { SaleActions } from "./sale-actions";
import { linkClass } from "./section";

// The member's own deals. Shows nothing when there are none. A card sale can be released or settled right here.
export async function MySales() {
  const found = await readDeals();
  if (found.failed) return <p role="alert" className="mb-4">Your sales didn&rsquo;t load. Refresh to try again.</p>;
  if (!found.rows.length) return null;
  const rules = await loadSaleRules();
  return (
    <section aria-labelledby="my-sales" className="mb-4 grid gap-3">
      <h2 id="my-sales" className="text-[20px]">Sales</h2>
      {found.rows.map((d) => {
        const side = d.side === "seller" ? "seller" : "buyer";
        const steps = saleSteps({ ...d, seller_id: "", buyer_id: "" }, side, rules).filter(isPayStep);
        return (
          <Card key={d.id}>
            <p className="font-semibold long-text">{d.title}</p>
            <p className="num"><span>{side === "buyer" ? "You bought:" : "You sold:"}</span> <span>{usd(d.amount_cents)}</span></p>
            <p className="my-1 text-[15px]">{dealLine(d)}</p>
            <p><Link href={`/market/deals/${d.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Open the deal</Link></p>
            <SaleActions order={d.id} steps={steps} />
          </Card>
        );
      })}
    </section>
  );
}
