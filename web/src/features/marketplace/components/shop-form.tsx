"use client";
import { useActionState, useState } from "react";
import { Button, Photo } from "@core/ui";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { saveShop } from "../actions/shop-save";
import { TEXT } from "../domain/form";
import type { Shop } from "../domain/shop-types";
import { uploadShopPhoto } from "./shop-upload";

const dollars = (cents: number | null | undefined) => (cents ? (cents / 100).toFixed(2) : "");
const Tick = ({ name, on, set, children }: { name: string; on: boolean; set: (v: boolean) => void; children: React.ReactNode }) => (
  <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name={name} checked={on} onChange={(e) => set(e.target.checked)} className="h-6 w-6 accent-teal" />{children}</label>
);

/** Open a shop, or change how it looks and works. */
export function ShopForm({ userId, shop, pages, logo }: { userId: string; shop: Shop | null; pages: { id: string; name: string }[]; logo: string | null }) {
  const [v, setV] = useState({
    name: shop?.name ?? "", about: shop?.about ?? "", profile_id: shop?.profile_id ?? "", pickup_note: shop?.pickup_note ?? "",
    ship_price: dollars(shop?.ship_cents), free_from: dollars(shop?.free_ship_cents), how_to_pay: shop?.how_to_pay ?? "", returns_note: shop?.returns_note ?? "",
  });
  const [pickup, setPickup] = useState(shop?.pickup ?? true);
  const [ships, setShips] = useState(shop?.ships ?? false);
  const [open, setOpen] = useState(shop?.open ?? true);
  const [picked, setPicked] = useState<File | null>(null);
  const [state, run, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveShop>>, form: FormData) => {
    if (picked) {
      const path = await uploadShopPhoto(userId, picked, 0);
      if (!path) return { ok: false, message: "The picture didn't upload. Check your signal and try again." };
      form.set("logo_path", path);
    }
    return saveShop(prev, form);
  }, null);
  const bind = (k: keyof typeof v) => ({ id: `shop-${k}`, name: k, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((now) => ({ ...now, [k]: e.target.value })) });

  return (
    <form action={run} className="grid gap-3">
      {shop && <input type="hidden" name="shop" value={shop.id} />}
      <Field label="Shop name" htmlFor="shop-name"><TextInput {...bind("name")} required minLength={2} maxLength={TEXT.line} /></Field>
      <Field label="About the shop" htmlFor="shop-about"><TextArea {...bind("about")} maxLength={TEXT.body} /></Field>
      {pages.length > 0 && (
        <Field label="Business page" htmlFor="shop-profile_id">
          <Select {...bind("profile_id")}><option value="">Just me</option>{pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </Field>
      )}
      <div className="field">
        <label htmlFor="shop-logo">Shop picture</label>
        {logo && !picked && <Photo src={logo} alt="Your shop picture" className="h-20 w-20 rounded-[12px] object-cover" />}
        <input id="shop-logo" type="file" accept="image/*" className="input min-h-12 py-2" onChange={(e) => setPicked(e.target.files?.[0] ?? null)} />
      </div>
      <fieldset className="grid gap-2 rounded-[16px] border border-line p-3">
        <legend className="font-semibold">How people get their order</legend>
        <Tick name="pickup" on={pickup} set={setPickup}>They pick it up</Tick>
        {pickup && <Field label="Where and when to pick up" htmlFor="shop-pickup_note"><TextArea {...bind("pickup_note")} maxLength={TEXT.long} /></Field>}
        <Tick name="ships" on={ships} set={setShips}>I ship it</Tick>
        {ships && (
          <div className="grid gap-2 md:grid-cols-2">
            <Field label="Shipping price, in dollars" htmlFor="shop-ship_price"><TextInput {...bind("ship_price")} inputMode="decimal" /></Field>
            <Field label="Free shipping from, in dollars" htmlFor="shop-free_from"><TextInput {...bind("free_from")} inputMode="decimal" /></Field>
          </div>
        )}
      </fieldset>
      <Field label="How people pay you" htmlFor="shop-how_to_pay" hint="Shown to buyers. They pay you directly."><TextArea {...bind("how_to_pay")} maxLength={TEXT.long} /></Field>
      <Field label="Returns" htmlFor="shop-returns_note"><TextArea {...bind("returns_note")} maxLength={TEXT.body} /></Field>
      <Tick name="open" on={open} set={setOpen}>The shop is open for orders</Tick>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : shop ? "Save shop" : "Open my shop"}</Button></div>
      <FormNote result={state} />
    </form>
  );
}
