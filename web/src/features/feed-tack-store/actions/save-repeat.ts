"use server";
import { cents, day, id, LOST, say, text, ticked, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { cleanBasket } from "@features/marketplace";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

const lines = (f: FormData) => { try { return cleanBasket(JSON.parse(String(f.get("lines") ?? "[]"))); } catch { return []; } };

export async function saveRepeat(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), every = whole(f, "every_days"), next = day(f, "next_on"), most = cents(f, "most"), list = lines(f);
  if (!shop) return say(false, LOST);
  if (!list.length) return say(false, "Pick at least one thing to order.");
  if (every === null || !next) return say(false, "Say how often, from 1 to 365 days, and the next day.");
  if (typedButBad(f, "most", most)) return say(false, "Type the most it may cost in dollars.");
  const p = {
    shop, name: text(f, "name", FIELD.name), lines: list, every_days: every, next_on: next, auto: ticked(f, "auto"), max_cents: most, zone: id(f, "zone"), ship_to: words(f, "ship_to", FIELD.long),
    account: ticked(f, "account"), paused: ticked(f, "paused"),
  };
  return after(await change("store_repeat_save", { p_repeat: id(f, "repeat"), p }), "Repeat order saved.");
}
