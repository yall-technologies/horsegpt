"use server";
import { redirect } from "next/navigation";
import { TEXT } from "../config/limits";
import { change } from "../data/call";
import { cents, id, ids, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const LOW = 3;
/** Turns stock into a Marketplace ad, saved as a draft. The next screen adds photos and publishes. */
export async function sellAction(_: FormResult, f: FormData): Promise<FormResult> {
  const picked = ids(f, "ids"), herd = id(f, "herd"), price = cents(f, "price"), title = text(f, "title"), state = text(f, "state").toUpperCase();
  if (!picked.length && !herd) return say(false, "Pick at least one animal or a herd.");
  if (title.length < LOW) return say(false, "Give the ad a title, like Ten Corriente roping steers.");
  if (Number.isNaN(price)) return say(false, "Type the price as dollars, or leave it empty for Call for price.");
  if (state && !/^[A-Z]{2}$/.test(state)) return say(false, "Write the state as two letters.");
  const r = await change<string>("stock_ad_make", { p_ids: picked, p_herd: herd, p: { title, about: text(f, "about", TEXT.notes), price_cents: price || null, city: text(f, "city", TEXT.name), state, sell_anyway: f.get("sell_anyway") === "on" } });
  if (!r.ok) return say(false, r.error);
  after(r, "");
  redirect(`/market/${r.id}/edit`);
}
