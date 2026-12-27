"use server";
import { day, id, LOST, say, signed, text, words, type FormResult } from "@core/forms/read";
import { FIELD } from "../config/limits";
import { after, change } from "../data/call";

export async function addStop(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), order = id(f, "order"), on = day(f, "day");
  if (!shop || !order) return say(false, LOST);
  if (!on) return say(false, "Pick a day from today on.");
  return after(await change("store_stop_add", { p_shop: shop, p_day: on, p_order: order, p_lat: signed(f, "lat"), p_lng: signed(f, "lng") }), "On the day's list.");
}
const SHIFTS = { up: -1, down: 1, off: 0 } as const;
/** One earlier, one later, or off the day. */
export async function shiftStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop"), by = text(f, "by");
  if (!stop || !Object.hasOwn(SHIFTS, by)) return say(false, LOST);
  return after(await change("store_stop_shift", { p_stop: stop, p_by: SHIFTS[by as keyof typeof SHIFTS] }), by === "off" ? "Taken off the day." : "Moved.");
}
export async function startDay(_: FormResult, f: FormData): Promise<FormResult> {
  const shop = id(f, "shop"), on = day(f, "day");
  if (!shop || !on) return say(false, LOST);
  const r = await change<number>("store_day_go", { p_shop: shop, p_day: on });
  return after(r, r.ok && Number(r.id) > 0 ? "The buyers were told it's on the way." : "Everyone on this list was already told.");
}
export async function finishStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop");
  return stop ? after(await change("store_stop_done", { p_stop: stop, p_proof: words(f, "proof", FIELD.address), p_note: words(f, "note", FIELD.long) }), "Delivered. The buyer was told.") : say(false, LOST);
}
export async function missStop(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = id(f, "stop");
  return stop ? after(await change("store_stop_missed", { p_stop: stop, p_why: text(f, "why", FIELD.address) }), "The buyer was told. It's back in the pile for another day.") : say(false, LOST);
}
