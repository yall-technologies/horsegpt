"use client";
import { useActionState, useState } from "react";
import { Button, ConfirmButton, Icon, Photo } from "@core/ui";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { saveProduct } from "../actions/shop-product-save";
import { TEXT } from "../domain/form";
import type { Product } from "../domain/shop-types";
import { uploadShopPhoto } from "./shop-upload";

// The database's limits on one product.
const PHOTOS_MAX = 10;
const SIZES_MAX = 50;
type Size = { key: string; id: string; label: string; price: string; stock: string; sku: string };
const blank = (key: string): Size => ({ key, id: "", label: "", price: "", stock: "", sku: "" });

export function ProductForm({ userId, shop, product, photos, categories }: {
  userId: string; shop: string; product: Product | null; photos: { path: string; url: string | null }[]; categories: string[];
}) {
  const [v, setV] = useState({ title: product?.title ?? "", body: product?.body ?? "", category: product?.category ?? "", options_name: product?.options_name ?? "", status: product?.status ?? "live" });
  const [sizes, setSizes] = useState<Size[]>(() => (product?.shop_variants.length
    ? product.shop_variants.map((x) => ({ key: x.id, id: x.id, label: x.label, price: (x.price_cents / 100).toFixed(2), stock: x.stock === null ? "" : String(x.stock), sku: x.sku ?? "" }))
    : [blank("first")]));
  const [kept, setKept] = useState(photos);
  const [added, setAdded] = useState<File[]>([]);
  const [state, run, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveProduct>>, form: FormData) => {
    for (const [i, file] of added.entries()) {
      const path = await uploadShopPhoto(userId, file, i);
      if (!path) return { ok: false, message: "A photo didn't upload. Check your signal and try again." };
      form.append("photo_path", path);
    }
    return saveProduct(prev, form);
  }, null);
  const bind = (k: keyof typeof v) => ({ id: `product-${k}`, name: k, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((now) => ({ ...now, [k]: e.target.value })) });
  const edit = (key: string, k: keyof Size, value: string) => setSizes((all) => all.map((s) => (s.key === key ? { ...s, [k]: value } : s)));

  return (
    <form action={run} className="grid gap-3">
      <input type="hidden" name="shop" value={shop} />
      {product && <input type="hidden" name="product" value={product.id} />}
      <Field label="Name of the product" htmlFor="product-title"><TextInput {...bind("title")} required minLength={2} maxLength={TEXT.line} /></Field>
      <Field label="Description" htmlFor="product-body"><TextArea {...bind("body")} maxLength={TEXT.page} /></Field>
      <Field label="Category" htmlFor="product-category">
        <TextInput {...bind("category")} list="product-categories" maxLength={TEXT.short} />
        <datalist id="product-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      </Field>

      <div className="grid gap-2">
        <p className="font-semibold">Photos</p>
        {kept.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {kept.map((p, i) => (
              <li key={p.path} className="relative">
                <input type="hidden" name="photo_path" value={p.path} />
                <Photo src={p.url} alt={`Photo ${i + 1}`} className="h-24 w-24 rounded-[12px] object-cover" />
                <button type="button" onClick={() => setKept((k) => k.filter((x) => x.path !== p.path))} className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full bg-card text-ink" aria-label={`Remove photo ${i + 1}`}><Icon name="close" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
        <label className="grid gap-1">Add photos
          <input type="file" accept="image/*" multiple className="input min-h-12 py-2" onChange={(e) => setAdded([...(e.target.files ?? [])].slice(0, PHOTOS_MAX - kept.length))} />
        </label>
      </div>

      <Field label="What differs between them" htmlFor="product-options_name" hint="Like Size or Color. Leave empty if there is only one.">
        <TextInput {...bind("options_name")} maxLength={TEXT.short} />
      </Field>
      <ul className="grid gap-2" aria-label="Sizes and prices">
        {sizes.map((s, i) => (
          <li key={s.key} className="grid grid-cols-2 gap-2 rounded-[14px] border border-line p-3 md:grid-cols-4">
            <input type="hidden" name="v_id" value={s.id} />
            <label className="grid gap-1 text-[14.5px]">Size or kind<TextInput name="v_label" value={s.label} maxLength={TEXT.short} onChange={(e) => edit(s.key, "label", e.target.value)} /></label>
            <label className="grid gap-1 text-[14.5px]">Price in dollars<TextInput name="v_price" inputMode="decimal" required value={s.price} onChange={(e) => edit(s.key, "price", e.target.value)} /></label>
            <label className="grid gap-1 text-[14.5px]">How many you have<TextInput name="v_stock" inputMode="numeric" value={s.stock} onChange={(e) => edit(s.key, "stock", e.target.value)} /></label>
            <label className="grid gap-1 text-[14.5px]">Your item number<TextInput name="v_sku" value={s.sku} maxLength={TEXT.short} onChange={(e) => edit(s.key, "sku", e.target.value)} /></label>
            {sizes.length > 1 && <div className="col-span-full"><Button type="button" variant="ghost" size="sm" onClick={() => setSizes((all) => all.filter((x) => x.key !== s.key))}>{`Remove size ${i + 1}`}</Button></div>}
          </li>
        ))}
      </ul>
      <p className="text-[14.5px] text-muted">Leave how many empty if you don&rsquo;t count it.</p>
      {sizes.length < SIZES_MAX && <div><Button type="button" onClick={() => setSizes((all) => [...all, blank(crypto.randomUUID())])}>Add another size</Button></div>}

      <Field label="Can people buy it?" htmlFor="product-status">
        <Select {...bind("status")}><option value="live">Yes, it&rsquo;s on sale</option><option value="draft">Not yet, only I can see it</option></Select>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save product"}</Button>
        {product && <ConfirmButton label="Remove this product" confirmLabel="Yes, remove it" name="remove" value="gone" disabled={pending} />}
      </div>
      <FormNote result={state} />
    </form>
  );
}
