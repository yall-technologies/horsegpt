import "server-only";
import Link from "next/link";
import { TextInput } from "@/components/care/fields";
import { dollars, facts } from "@core/forms/show";
import { liveNumbers } from "@core/policy/live";
import { Badge, Button, ButtonLink, EmptyState } from "@core/ui";
import { MoreBox } from "@core/ui/more-box";
import { FIELD } from "../config/limits";
import { items, places, placeStock, sizes } from "../data/store";
import { lowFirst, stockRows, type StockRow } from "../domain/stock";
import type { Item, Place } from "../domain/types";
import { CARD, linkClass, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";
import { ItemForm, PlaceForm, StockChange } from "./stock-forms";

function One({ s, places: spots, item }: { s: StockRow; places: Place[]; item?: Item }) {
  const where = (id: string) => spots.find((p) => p.id === id)?.name;
  return (
    <li className={CARD}>
      <div className="flex flex-wrap items-start gap-2"><h3 className="min-w-0 flex-1 basis-40 text-[17px] long-text">{s.title}</h3>{s.low && <Badge tone="warn">Low</Badge>}<span className="text-[18px] font-bold num">{s.stock ?? <span className="text-[15px] font-normal text-muted">Not counted</span>}</span></div>
      <p className="text-[15px] text-muted">{facts(dollars(s.price_cents), item?.cost_cents != null && `costs you ${dollars(item.cost_cents)}`, item?.vendor && `from ${item.vendor}`, item?.taxable === false && "no tax")}</p>
      {s.at.length > 0 && <p className="text-[15px]">{facts(`Main store: ${Math.max(s.main ?? 0, 0)}`, ...s.at.map((a) => `${where(a.place) ?? "Another place"}: ${a.qty}`))}</p>}
      {(s.main ?? 0) < 0 && <p className="font-semibold">The places hold more than the total. Count one of them again.</p>}
      <MoreBox title="Change the stock"><StockChange variant={s.variant} title={s.title} places={spots.map(({ id, name }) => ({ id, name }))} /></MoreBox>
      <MoreBox title="Tax, cost and low mark"><ItemForm product={s.product} item={item} /></MoreBox>
    </li>
  );
}
async function Stock({ r, q, low }: { r: Ready; q: string; low: boolean }) {
  const [all, spots, { shop_low_stock: usual }] = await Promise.all([sizes(r.shop.id), places(r.shop.id), liveNumbers(["shop_low_stock"])]);
  const [stock, known] = await Promise.all([placeStock(spots.rows.map((p) => p.id)), items([...new Set(all.rows.map((s) => s.product))])]);
  if (all.failed || spots.failed || stock.failed || known.failed) return <NotLoaded what="Your stock" />;
  const rows = lowFirst(stockRows(all.rows, stock.rows, known.rows, usual)), lows = rows.filter((s) => s.low).length;
  const shown = rows.filter((s) => (!low || s.low) && s.title.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      {!rows.length ? <EmptyState icon="farm" title="Nothing on sale yet" body="Put a product on sale in your shop and count it here." action={{ label: "Add a product", href: "/shop/manage?product=new" }} /> : (
        <>
          <form role="search" className="flex flex-wrap items-end gap-2"><label className="grid min-w-0 flex-1 basis-52 gap-1"><span className="font-semibold">Find a product</span><TextInput name="q" type="search" defaultValue={q} maxLength={FIELD.name} /></label><Button type="submit">Find</Button></form>
          {(lows > 0 || low) && <p><Link href={low ? "/counter/stock" : "/counter/stock?low=1"} className={linkClass}>{low ? "Show everything" : `Show only what's low (${lows})`}</Link></p>}
          {!shown.length ? <p>{low ? "Nothing is low." : "Nothing here has that name."}</p>
            : <ul aria-label="Stock" className="grid gap-3">{shown.map((s) => <One key={s.variant} s={s} places={spots.rows} item={known.rows.find((i) => i.product_id === s.product)} />)}</ul>}
        </>
      )}
      <Part id="places" title="Places" sub="The register can sell from any of these, and the main store holds the rest.">
        {spots.rows.length > 0 && <ul aria-label="Places" className="grid gap-3">{spots.rows.map((p) => <li key={`${p.id}-${p.name}`} className="min-w-0"><MoreBox title={p.name}><PlaceForm shop={r.shop.id} place={{ id: p.id, name: p.name }} /></MoreBox></li>)}</ul>}
        <MoreBox key={spots.rows.length} title="Add a place"><PlaceForm shop={r.shop.id} /></MoreBox>
      </Part>
    </>
  );
}
export async function StockPage({ searchParams }: { searchParams: Promise<{ q?: string; low?: string }> }) {
  const sp = await searchParams;
  return <CounterGate tab="stock" title="Stock" action={<ButtonLink href="/shop/manage?product=new" icon="plus">Add a product</ButtonLink>}>{(r) => <Stock r={r} q={String(sp.q ?? "").trim().slice(0, FIELD.name)} low={sp.low === "1"} />}</CounterGate>;
}
