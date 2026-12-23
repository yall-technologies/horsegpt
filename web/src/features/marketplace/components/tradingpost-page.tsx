import "server-only";
import { ButtonLink, Card, PageHeader } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";
import { SettleOrderForm } from "./settle-order-form";

const NEWEST = 20;
const CENTS_PER_DOLLAR = 100;
const dollars = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD" });
// "pre_purchase_exam" -> "Pre purchase exam"
const words = (code: string) => code.charAt(0).toUpperCase() + code.slice(1).replace(/_/g, " ");

function Rows({ title, empty, rows }: { title: string; empty: string; rows: { id: string; label: string; side: string }[] }) {
  return (
    <section className="grid gap-2">
      <h2>{title}</h2>
      {rows.length === 0 ? <p className="text-[15px] text-muted">{empty}</p> : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] bg-card">
          {rows.map((r) => <li key={r.id} className="flex min-h-12 items-center gap-3 px-4"><span className="flex-1">{r.label}</span><span className="num text-muted">{r.side}</span></li>)}
        </ul>
      )}
    </section>
  );
}

export async function TradingPostPage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const orders = ((await sb.from("tradingpost_orders").select("id, amount_cents, status").limit(NEWEST)).data ?? []) as
    { id: string; amount_cents: number; status: string }[];
  const leads = ((await sb.from("tradingpost_leads").select("id, kind, status").limit(NEWEST)).data ?? []) as
    { id: string; kind: string; status: string }[];
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      <PageHeader title="Selling desk"  />
      <p className="flex flex-wrap gap-2">
        <ButtonLink href="/market" size="sm">Browse ads</ButtonLink>
        <ButtonLink href="/pos" size="sm">Take a payment</ButtonLink>
        <ButtonLink href="/deal-papers" size="sm">Sale papers</ButtonLink>
      </p>
      <Rows title="Orders" empty="Orders show here when a buyer says yes."
        rows={orders.map((o) => ({ id: o.id, label: words(o.status), side: dollars(o.amount_cents) }))} />
      <Rows title="People asking" empty="Questions from buyers show here."
        rows={leads.map((l) => ({ id: l.id, label: words(l.kind), side: words(l.status) }))} />
      {me?.isAdmin ? <Card><h2>Settle an order</h2><SettleOrderForm /></Card> : null}
    </div>
  );
}
