import "server-only";
import { Card } from "@core/ui";
import { loadRows } from "@core/data/safe";
import { getMe, supabaseServer } from "@core/supabase/server";
import { usd } from "@core/plans/replaces";
import { saleLine, saleSide, saleSteps, type SaleOrder } from "../domain/order-release";
import { loadSaleRules } from "../services/sale-rules";
import { SaleActions } from "./sale-actions";

const SHOWN = 50;
const COLUMNS = "id, seller_id, buyer_id, amount_cents, status, released_at, problem_at, problem_reason";
const WHO = { buyer: "You bought", seller: "You sold", admin: "To decide" } as const;

// The member's own sales, plus any an admin has to decide. Shows nothing when there are none.
export async function MySales() {
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const mine = `buyer_id.eq.${me.userId},seller_id.eq.${me.userId}`;
  const { rows, state } = await loadRows<SaleOrder>(sb.from("tradingpost_orders").select(COLUMNS)
    .or(me.isAdmin ? `${mine},problem_at.not.is.null` : mine).order("created_at", { ascending: false }).limit(SHOWN));
  if (state === "error") return <p role="alert" className="mb-4">Your sales didn&rsquo;t load. Refresh to try again.</p>;
  const shown = rows.filter((o) => saleSide(o, me.userId) !== "admin" || o.status === "paid");
  if (!shown.length) return null;
  const rules = await loadSaleRules();
  return (
    <section aria-labelledby="my-sales" className="mb-4 grid gap-3">
      <h2 id="my-sales" className="text-[20px]">Sales</h2>
      {shown.map((o) => {
        const side = saleSide(o, me.userId);
        return (
          <Card key={o.id}>
            <p className="font-semibold num">{WHO[side]}: {usd(o.amount_cents, { cents: true })}</p>
            <p className="my-2 max-w-prose text-[15px]">{saleLine(o, side, rules)}</p>
            {o.problem_reason && <p className="mb-2 max-w-prose whitespace-pre-line text-[15px] long-text">Reported: {o.problem_reason}</p>}
            <SaleActions order={o.id} freezes={rules.problemFreezes} steps={saleSteps(o, side, rules)} />
          </Card>
        );
      })}
    </section>
  );
}
