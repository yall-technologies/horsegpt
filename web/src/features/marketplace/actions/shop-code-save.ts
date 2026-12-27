"use server";
import { cents, id, say, text, ticked, whole, LOST, TEXT, type FormResult } from "../domain/form";
import { change } from "../data/call";
import { after } from "../services/after";

export async function saveCode(_: FormResult, form: FormData): Promise<FormResult> {
  const shop = id(form, "shop");
  if (!shop) return say(false, LOST);
  const percent = text(form, "kind") === "percent";
  const amount = percent ? whole(form, "value") : cents(form, "value");
  if (!amount) return say(false, "Give either a percent off or an amount off.");
  const off = ticked(form, "off");
  const r = await change("shop_code_save", {
    p_shop: shop,
    p: { code: text(form, "code", TEXT.short), percent_off: percent ? amount : null, cents_off: percent ? null : amount, ends_at: text(form, "ends_at", TEXT.short), uses_max: whole(form, "uses_max"), off },
  });
  return after(r, off ? "Code turned off." : "Code saved.", "/shop/manage");
}
