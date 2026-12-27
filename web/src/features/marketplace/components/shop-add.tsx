"use client";
import { useState } from "react";
import { Button, cx } from "@core/ui";
import { TextInput } from "@/components/care/fields";
import { usd } from "@/lib/market/core";
import { addToBasket, BASKET_MAX_QTY, basketCount } from "../domain/basket-rules";
import type { Variant } from "../domain/shop-types";
import { BasketLink } from "./basket-link";
import { useBasket } from "./basket-store";

/** Pick a size or kind, how many, and add it to the basket. */
export function AddToBasket({ member, shop, variants, optionsName, low, open }: { member: string; shop: string; variants: Variant[]; optionsName: string | null; low: number; open: boolean }) {
  const [picked, setPicked] = useState((variants.find((v) => v.stock !== 0) ?? variants[0])?.id ?? "");
  const [qty, setQty] = useState("1");
  const [said, setSaid] = useState<"added" | "short" | "failed" | null>(null);
  const { lines, save } = useBasket(member, shop);
  const v = variants.find((x) => x.id === picked);
  const choose = variants.length > 1 || Boolean(v?.label);
  const soldOut = v?.stock === 0;

  function add() {
    const n = Math.floor(Number(qty));
    if (!v || !(n >= 1)) return;
    const already = lines.find((l) => l.variant === v.id)?.qty ?? 0;
    if (v.stock !== null && already + n > v.stock) { setSaid("short"); return; }
    setSaid(save((now) => addToBasket(now, v.id, n)) ? "added" : "failed");
  }

  return (
    <div className="grid gap-3">
      {choose && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">{optionsName ?? "Pick one"}</legend>
          {variants.map((x) => (
            <label key={x.id} className={cx("flex min-h-12 items-center gap-3 rounded-[12px] border-[1.5px] px-3 py-2", x.id === picked ? "border-teal bg-soft" : "border-line bg-card")}>
              <input type="radio" name="variant" checked={x.id === picked} onChange={() => { setPicked(x.id); setSaid(null); }} className="h-5 w-5 accent-teal" />
              <span className="min-w-0 flex-1 long-text">{x.label || "Standard"}</span>
              <span className="num font-semibold">{usd(x.price_cents)}</span>
              {x.stock === 0 && <span className="text-[14.5px]">Sold out</span>}
            </label>
          ))}
        </fieldset>
      )}
      {v && !choose && <p className="text-[20px] font-bold num">{usd(v.price_cents)}</p>}
      {v && v.stock !== null && v.stock > 0 && v.stock <= low && <p className="font-semibold"><span>Only a few left:</span> <span className="num">{v.stock}</span></p>}
      {!open ? <p className="font-semibold">The shop is closed right now.</p>
        : soldOut ? <p className="font-semibold">Sold out</p>
        : (
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid w-28 gap-1 font-semibold">How many
              <TextInput type="number" inputMode="numeric" min={1} max={v?.stock ?? BASKET_MAX_QTY} value={qty} onChange={(e) => { setQty(e.target.value); setSaid(null); }} />
            </label>
            <Button type="button" variant="primary" onClick={add}>Add to basket</Button>
          </div>
        )}
      <p role="status" aria-live="polite" className={said ? "font-semibold" : "sr-only"}>
        {said === "added" ? "Added to your basket." : said === "short" ? "There aren't that many left." : said === "failed" ? "This phone couldn't keep your basket." : ""}
      </p>
      {basketCount(lines) > 0 && <div><BasketLink member={member} shop={shop} /></div>}
    </div>
  );
}
