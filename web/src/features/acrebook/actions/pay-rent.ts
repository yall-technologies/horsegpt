"use server";
import { after, saveRow } from "@core/data/rows";
import { cents, day, id, LOST, pick, say, typedButBad, words, type FormResult } from "@core/forms/read";
import { FIELD, keysOf, PAID_HOW } from "../config/limits";
import { rentToMoney } from "../services/rent-to-money";

/** Marks one rent payment paid. Rent the member pays out also goes in Money as an expense when they ask for it. */
export async function payRent(_: FormResult, f: FormData): Promise<FormResult> {
  const rent = id(f, "id"), on = day(f, "paid_on"), how = pick(f, "paid_how", keysOf(PAID_HOW)), paid = cents(f, "paid");
  if (!rent || !how) return say(false, LOST);
  if (!on) return say(false, "Pick the day it was paid.");
  if (paid === null || typedButBad(f, "paid", paid)) return say(false, "Type how much was paid, like 1,200.");
  const r = await saveRow("acrebook_rents", rent, { paid_on: on, paid_cents: paid, paid_how: how, note: words(f, "note", FIELD.address) });
  if (!r.ok || f.get("to_money") !== "1") return after(r, "The rent is marked paid.", "/acres", "/acres/[id]");
  const filed = await rentToMoney(rent, { cents: paid, on });
  return after(r, filed ? "The rent is marked paid, and it's in Money as an expense." : "The rent is marked paid. It couldn't be added to Money.", "/acres", "/acres/[id]");
}
