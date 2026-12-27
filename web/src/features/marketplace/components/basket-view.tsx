"use client";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Button, ButtonLink, EmptyState, Icon } from "@core/ui";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { usd } from "@/lib/market/core";
import { priceBasket, type Quote } from "../actions/basket-price";
import { placeOrder } from "../actions/order-place";
import { BASKET_MAX_QTY, setQty } from "../domain/basket-rules";
import { zoneChoice, zoneIn, type BasketStore } from "../domain/basket-store-parts";
import { TEXT } from "../domain/form";
import { useBasket } from "./basket-store";
import { AreaPart, TotalPart } from "./basket-parts";
import { Box, linkClass } from "./section";

type Props = {
  member: string;
  shop: { id: string; open: boolean; pickup: boolean; ships: boolean; pickupNote: string | null; howToPay: string | null };
  minor: boolean; card: boolean; store: BasketStore | null;
};
const Choice = ({ name, value, now, pick, children }: { name: string; value: string; now: string; pick: (v: string) => void; children: React.ReactNode }) => (
  <label className="flex min-h-11 items-center gap-3"><input type="radio" name={name} value={value} checked={now === value} onChange={() => pick(value)} className="h-5 w-5 accent-teal" />{children}</label>
);

export function BasketView({ member, shop, minor, card, store }: Props) {
  const { lines, save, ready } = useBasket(member, shop.id);
  const [get, setGet] = useState(shop.pickup ? "pickup" : !shop.ships && store?.areas[0] ? zoneChoice(store.areas[0].id) : "ship");
  const [pay, setPay] = useState("direct");
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState<(Quote & { of: string }) | null>(null);
  const [tries, setTries] = useState(0);
  const [placed, setPlaced] = useState(false);
  const [state, run, pending] = useActionState(async (prev: Awaited<ReturnType<typeof placeOrder>>, form: FormData) => {
    const r = await placeOrder(prev, form);
    if (r?.ok) { setPlaced(true); save(() => []); }
    else setTries((n) => n + 1); // the price may have moved, so work it out again
    return r;
  }, null);
  const ship = get === "ship", zone = zoneIn(get), area = store?.areas.find((a) => a.id === zone) ?? null, account = minor ? null : store?.account ?? null;
  const asked = JSON.stringify([lines, code, ship, zone]);

  useEffect(() => {
    if (!lines.length) return;
    let gone = false;
    priceBasket(shop.id, lines, code, ship, zone)
      .then((q) => { if (!gone) setQuote({ ...q, of: asked }); })
      .catch(() => { if (!gone) setQuote({ lines: [], totals: null, problem: "Your basket didn't load. Check your signal and try again.", of: asked }); });
    return () => { gone = true; };
  }, [shop.id, lines, code, ship, zone, asked, tries]);

  if (placed) {
    return (
      <Box>
        <p role="status" className="flex items-center gap-2 text-[18px] font-semibold"><Icon name="check" />Order placed.</p>
        <p>{minor ? "A parent or guardian has to say yes before the shop gets it. We told them." : pay === "account" ? "The store has it. It goes on your house account." : "The shop has it. You pay them directly unless you chose a card."}</p>
        {shop.howToPay && !minor && pay === "direct" && <p className="whitespace-pre-line long-text"><span className="font-semibold">How to pay:</span> {shop.howToPay}</p>}
        <div><ButtonLink href="/shop/orders" variant="primary">See my orders</ButtonLink></div>
      </Box>
    );
  }
  if (!ready) return <p role="status">Loading…</p>;
  if (!lines.length) return <EmptyState icon="farm" title="Your basket is empty" action={{ label: "See the shop's products", href: `/shop/${shop.id}` }} />;

  const shown = quote?.lines.filter((l) => lines.some((x) => x.variant === l.variant)) ?? [];
  const totals = quote?.totals;
  const current = quote?.of === asked;
  return (
    <div className="grid gap-4">
      <ul aria-label="In your basket" className="grid gap-2">
        {shown.map((l) => (
          <li key={l.variant} className="flex flex-wrap items-center gap-3 rounded-[16px] border border-line bg-card p-3">
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-semibold long-text">{l.title}</p>
              {l.label && <p className="text-[15px] text-muted long-text">{l.label}</p>}
              {l.gone ? <p className="font-semibold">No longer sold. Take it out.</p> : <p className="num">{usd(l.price_cents)}</p>}
              {!l.gone && l.stock !== null && l.stock < l.qty && <p className="font-semibold"><span>Not enough left. In stock:</span> <span className="num">{l.stock}</span></p>}
            </div>
            <label className="grid w-24 gap-1 text-[14.5px]">How many
              <TextInput type="number" inputMode="numeric" min={1} max={BASKET_MAX_QTY} value={lines.find((x) => x.variant === l.variant)?.qty ?? 0}
                onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (n >= 1) save((now) => setQty(now, l.variant, n)); }} />
            </label>
            <Button type="button" variant="ghost" size="icon" aria-label={`Take out ${l.title} ${l.label}`.trim()} onClick={() => save((now) => setQty(now, l.variant, 0))}><Icon name="trash" /></Button>
          </li>
        ))}
      </ul>

      <div className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
        <Field label="Discount code" htmlFor="basket-code">
          <div className="flex gap-2">
            <TextInput id="basket-code" className="min-w-0 flex-1" autoCapitalize="characters" maxLength={TEXT.short} value={typed} onChange={(e) => setTyped(e.target.value)} />
            <Button type="button" onClick={() => { setCode(typed.trim()); setTries((n) => n + 1); }}>Use code</Button>
          </div>
        </Field>
      </div>

      <form action={run} className="grid gap-4">
        <input type="hidden" name="shop" value={shop.id} />
        <input type="hidden" name="lines" value={JSON.stringify(lines)} />
        <input type="hidden" name="code" value={code} />
        <input type="hidden" name="seen" value={totals?.total_cents ?? ""} />
        <fieldset className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          <legend className="font-semibold">How you get it</legend>
          {shop.pickup && <Choice name="get" value="pickup" now={get} pick={setGet}>Pick it up</Choice>}
          {shop.ships && <Choice name="get" value="ship" now={get} pick={setGet}>Have it shipped</Choice>}
          {store?.areas.map((a) => <Choice key={a.id} name="get" value={zoneChoice(a.id)} now={get} pick={setGet}><span className="min-w-0 long-text"><span>The store brings it:</span> {a.name}, <span className="num">{a.fee}</span></span></Choice>)}
          {store?.failed && <p role="alert">The store&rsquo;s delivery areas or your account didn&rsquo;t load. Reload to see them.</p>}
          {get === "pickup" && shop.pickupNote && <p className="whitespace-pre-line text-[15px] text-muted long-text">{shop.pickupNote}</p>}
          {(ship || zone) && <Field label={zone ? "Address to bring it to" : "Address to send it to"} htmlFor="basket-address"><TextArea id="basket-address" name="ship_to" required maxLength={TEXT.long} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>}
          {area && <AreaPart key={area.id} area={area} />}
        </fieldset>
        {!minor && <Field label="Note to the shop" htmlFor="basket-note"><TextArea id="basket-note" name="note" maxLength={TEXT.long} value={note} onChange={(e) => setNote(e.target.value)} /></Field>}

        <div aria-live="polite" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
          {quote?.problem && <p role="alert" className="font-semibold">{quote.problem}</p>}
          {totals ? (
            <TotalPart totals={totals} ship={ship} drive={zone !== null} />
          ) : !quote && <p>Working out the total…</p>}
          {!quote?.totals && code && <div><Button type="button" variant="ghost" onClick={() => { setCode(""); setTyped(""); }}>Go on without the code</Button></div>}
        </div>

        <fieldset className="grid gap-1 rounded-[16px] border border-line bg-card p-4">
          <legend className="font-semibold">Paying</legend>
          {(card || account) && <Choice name="pay" value="direct" now={pay} pick={setPay}>Pay the shop directly</Choice>}
          {card && <Choice name="pay" value="card" now={pay} pick={setPay}>Pay by card (test cards only)</Choice>}
          {account && <Choice name="pay" value="account" now={pay} pick={setPay}>Put it on my house account</Choice>}
          {pay === "account" && account && <><input type="hidden" name="account" value="1" /><p className="text-[15px]"><span>You owe now:</span> <span className="num">{usd(account.owed_cents)}</span>{account.limit_cents !== null && <> · <span>Limit:</span> <span className="num">{usd(account.limit_cents)}</span></>}</p></>}
          {pay === "direct" && <p className="whitespace-pre-line long-text">{shop.howToPay ?? "You pay the shop directly. Ask them how."}</p>}
          {pay === "card" && <input type="hidden" name="card" value="1" />}
        </fieldset>
        {minor && <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 font-semibold">You&rsquo;re under 18, so a parent or guardian has to say yes before the shop gets this order.</p>}
        {!shop.open && <p className="font-semibold">The shop is closed right now.</p>}
        <div><Button type="submit" variant="primary" disabled={pending || !shop.open || !totals || !current}>{pending ? "Placing the order…" : "Place the order"}</Button></div>
        <p role="status" aria-live="polite" className={state && !state.ok ? "font-semibold" : "sr-only"}>{state && !state.ok ? state.message : ""}</p>
      </form>
      <p><Link href={`/shop/${shop.id}`} className={`${linkClass} inline-flex min-h-11 items-center`}>Add more from this shop</Link></p>
    </div>
  );
}
