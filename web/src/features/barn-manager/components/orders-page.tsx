import { Badge, ButtonLink, EmptyState, ErrorState } from "@core/ui";
import { unitWord } from "@/lib/unit-words";
import { longDate } from "@/lib/care-dates";
import { orderLow } from "../actions/order-low";
import { barnView, type Asked } from "../data/barn";
import { optionsFor } from "../data/options";
import { stockOrders, type Order, type OrderLine } from "../data/stock";
import { amount, dollars, dots } from "../domain/say";
import type { Options } from "../domain/spec";
import { BarnFrame } from "./barn-frame";
import { FormButton } from "./form-button";
import { Quiet, Row, Rows } from "./panel";
import { RunButton, TapButton } from "./tap-button";

const STATE = { list: { word: "Still a list", tone: "neutral" }, ordered: { word: "Ordered", tone: "warn" }, received: { word: "In stock", tone: "ok" } } as const;
const costOf = (lines: readonly OrderLine[]) => lines.reduce((n, l) => n + Number(l.amount) * Number(l.cost_cents ?? 0), 0);

function OrderCard({ order: o, barn, options, edit }: { order: Order & { lines: OrderLine[] }; barn: string; options: Options; edit: boolean }) {
  const name = o.supplier || "Supply order";
  const open = o.state !== "received", cost = costOf(o.lines);
  return (
    <section aria-label={`${name}, ${longDate(o.created_at.slice(0, "2026-01-01".length))}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1"><h2 className="long-text text-[18px]">{name}</h2><p className="text-[15px] text-muted">{dots(o.ordered_on ? `Ordered ${longDate(o.ordered_on)}` : `Started ${longDate(o.created_at.slice(0, "2026-01-01".length))}`, o.received_on && `came ${longDate(o.received_on)}`, cost > 0 && `about ${dollars(cost)}`, o.note)}</p></div>
        <Badge tone={STATE[o.state].tone}>{STATE[o.state].word}</Badge>
      </div>
      {o.lines.length ? (
        <Rows label={`What is on the order: ${name}`}>
          {o.lines.map((l) => <Row key={l.id} title={l.name} more={dots(`${amount(Number(l.amount))} ${unitWord(Number(l.amount), l.unit)}`, l.cost_cents !== null && `${dollars(Number(l.cost_cents))} each`, l.got !== null && `${amount(Number(l.got))} came`, !l.item_id && "not in your stock yet")}
            side={edit && open && <FormButton form="orderLine" barn={barn} options={options} values={l} label="Change" variant="ghost" about={l.name} />} />)}
        </Rows>
      ) : <Quiet>Nothing on it yet.</Quiet>}
      {edit && open && (
        <div className="flex flex-wrap gap-2">
          <FormButton form="orderLine" barn={barn} options={options} carry={{ order_id: o.id }} label="Add something" icon="plus" />
          <FormButton form="order" barn={barn} values={o} label={o.state === "list" ? "Mark it ordered or change it" : "Change"} variant="ghost" about={name} />
          {o.lines.length > 0 && <TapButton act="orderReceive" args={{ order: o.id }} label="It came" ask="Tap again to add it to stock" variant="primary" icon="check" />}
        </div>
      )}
    </section>
  );
}

async function Body({ barn, edit }: { barn: string; edit: boolean }) {
  const [orders, options] = await Promise.all([stockOrders(barn), optionsFor(barn, ["stock"])]);
  if (orders.state === "error") return <ErrorState title="The orders didn't load." body="Reload the page to try again." />;
  return (
    <div className="grid gap-4">
      {edit && <div className="flex flex-wrap gap-2"><RunButton go={orderLow} label="Order what is running low" variant="primary" size="md" icon="plus" className="max-md:w-full" /><FormButton form="order" barn={barn} label="Start an empty order" size="md" className="max-md:w-full" /></div>}
      {orders.rows.length ? orders.rows.map((o) => <OrderCard key={o.id} order={o} barn={barn} options={options} edit={edit} />)
        : <EmptyState icon="doc" title="No orders yet" body="Start one from what is running low. When it comes, one tap adds it to your stock." />}
    </div>
  );
}

export async function OrdersPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  return <BarnFrame view={view} screen="orders" action={<ButtonLink href="/barn/stock" size="sm">Stock</ButtonLink>}>{view.barn && <Body barn={view.barn.barn_id} edit={view.can.edit} />}</BarnFrame>;
}
