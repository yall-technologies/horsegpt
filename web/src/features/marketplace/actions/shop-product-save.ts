"use server";
import { redirect } from "next/navigation";
import { priceToCents } from "@/lib/market/core";
import { id, say, text, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function saveProduct(_: FormResult, form: FormData): Promise<FormResult> {
  const shop = id(form, "shop");
  if (!shop) return say(false, LOST);
  const all = (k: string) => form.getAll(k).map((v) => String(v).trim());
  const [ids, labels, prices, stocks, skus] = ["v_id", "v_label", "v_price", "v_stock", "v_sku"].map(all) as [string[], string[], string[], string[], string[]];
  const variants = [];
  for (const [i, raw] of prices.entries()) {
    const price = priceToCents(raw);
    const stock = (stocks[i] ?? "").replace(/,/g, "");
    if (price === null) return say(false, "Give every size a price in dollars, like 12.50.");
    if (stock && !/^\d{1,7}$/.test(stock)) return say(false, "How many you have is a whole number. Leave it empty if you don't count it.");
    variants.push({ id: ids[i] ?? "", label: labels[i] ?? "", price_cents: price, stock: stock ? Number(stock) : null, sku: skus[i] ?? "" });
  }
  const r = await change<string>("shop_product_save", {
    p_shop: shop, p_product: id(form, "product"),
    p: {
      title: text(form, "title", TEXT.line), body: text(form, "body", TEXT.page), category: text(form, "category", TEXT.short), options_name: text(form, "options_name", TEXT.short),
      status: text(form, "remove") === "gone" ? "gone" : text(form, "status") || "draft", photos: all("photo_path").map((path) => ({ path })), variants,
    },
  });
  const said = after(r, "Product saved.", "/shop/manage", "/shop", "/pos", `/shop/${shop}`);
  if (r.ok) redirect("/shop/manage?saved=product");
  return said;
}
