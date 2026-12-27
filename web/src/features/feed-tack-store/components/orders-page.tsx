import "server-only";
import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { dayWords } from "@core/forms/days";
import { dollars } from "@core/forms/show";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { MoveOrder, OrderCard, shopOrders, type ShopOrder } from "@features/marketplace/server";
import { cancelOrder } from "../actions/cancel-order";
import { finishOrder } from "../actions/finish-order";
import { PAST_SHOWN } from "../config/limits";
import { orderExtras } from "../data/mine";
import { accountFacts, specials, zones } from "../data/store";
import { isDelivery, isOpen } from "../domain/orders";
import type { OrderExtra } from "../domain/types";
import { linkClass, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";
import { SpecialsPart } from "./specials-part";

type Known = { extra: Map<string, OrderExtra>; zone: Map<string, string>; account: Map<string, string> };
function One({ o, known }: { o: ShopOrder; known: Known }) {
  const x = known.extra.get(o.id), account = x?.account_id ? known.account.get(x.account_id) : undefined, open = isOpen(o), drive = isDelivery(x);
  return (
    <OrderCard o={o} side="shop" title={o.buyer ?? "Someone at the counter"}>
      {x?.account_id && <p className="text-[15px]"><span>House account:</span> <Link href={`/counter/accounts/${x.account_id}`} className={linkClass}>{account ?? "Open it"}</Link></p>}
      {drive && <p className="font-semibold"><span>You deliver it:</span> {x?.zone_id && known.zone.get(x.zone_id)}{x?.deliver_on && `, ${dayWords(x.deliver_on)}`}</p>}
      {(x?.deposit_cents ?? 0) > 0 && <p className="text-[15px]"><span>Deposit already paid:</span> {dollars(x?.deposit_cents)}</p>}
      {open && drive && <p><Link href={`/counter/delivery${x?.deliver_on ? `?day=${x.deliver_on}` : ""}`} className={linkClass}>Put it on a delivery day</Link></p>}
      {open && !drive && <MoveOrder order={o.id} pickup={o.pickup} moved={o.status !== "new"} carrier={o.carrier} tracking={o.tracking} />}
      {o.deal_id && <p><Link href={`/market/deals/${o.deal_id}`} className={linkClass}>Take payment, finish or call off</Link></p>}
      {open && x?.account_id && !o.deal_id && (
        <div className="flex flex-wrap items-start gap-3"><ActionForm action={finishOrder} submit="They have it. Finish" variant="secondary" hidden={{ order: o.id }} /><SureForm action={cancelOrder} hidden={{ order: o.id }} label="Call it off" sure="Tap again to call it off" /></div>
      )}
    </OrderCard>
  );
}
async function Orders({ r }: { r: Ready }) {
  const [orders, mine, areas, accounts] = await Promise.all([shopOrders(r.shop.id), specials(r.shop.id), zones(r.shop.id), accountFacts(r.shop.id)]);
  if (orders.failed) return <NotLoaded what="Your orders" />;
  const known: Known = { extra: await orderExtras(orders.rows.map((o) => o.id)), zone: new Map(areas.rows.map((z) => [z.id, z.name])), account: new Map(accounts.rows.map((a) => [a.id, a.name])) };
  const open = orders.rows.filter(isOpen), past = orders.rows.filter((o) => !isOpen(o)).slice(0, PAST_SHOWN);
  return (
    <>
      <Part id="todo" title="Orders to do">{open.length ? <ul aria-label="Orders to do" className="grid gap-3">{open.map((o) => <One key={`${o.id}-${o.status}`} o={o} known={known} />)}</ul> : <p className="text-muted">No orders waiting.</p>}</Part>
      <Part id="special" title="Special orders" sub="Things you order in for one buyer.">{mine.failed ? <NotLoaded what="Your special orders" /> : <SpecialsPart shop={r.shop.id} rows={mine.rows} accounts={accounts.rows.filter((a) => !a.closed_at).map(({ id, name }) => ({ id, name }))} today={r.today} />}</Part>
      {past.length > 0 && <MoreBox title="Latest sales and finished orders"><ul aria-label="Latest sales" className="grid gap-3">{past.map((o) => <One key={o.id} o={o} known={known} />)}</ul></MoreBox>}
    </>
  );
}
export const OrdersPage = () => <CounterGate tab="orders" title="Orders">{(r) => <Orders r={r} />}</CounterGate>;
