"use server";
import { WORDS } from "../config/money-limits";
import { horseChoices } from "../data/horses";
import { ASSET_KEYS, sideOf } from "../domain/assets";
import { centsIn, dayIn, idIn, oneOf, text, type Result } from "../domain/form";
import { bookForWrite } from "../services/book-for-write";
import { runSave } from "../services/run-save";

const NOTE_LEN = 500;
const FULL_RATE = 100;

export async function saveAsset(f: FormData): Promise<Result> {
  const kind = oneOf(f, "kind", ASSET_KEYS);
  if (!kind) return { ok: false, message: "Pick what it is." };
  const name = text(f, "name");
  if (!name) return { ok: false, message: "Give it a name." };
  const value = centsIn(f, "value");
  if (value === null) return { ok: false, message: "Enter what it is worth or what you still owe, like 4500." };
  if (["cost", "payment"].some((key) => text(f, key) && centsIn(f, key) === null)) return { ok: false, message: "Enter amounts as numbers, like 250.00." };
  const rateText = text(f, "rate", WORDS.amount);
  const rate = rateText ? Number(rateText) : null;
  if (rate !== null && !(rate >= 0 && rate <= FULL_RATE)) return { ok: false, message: "Enter the interest rate as a number from 0 to 100." };
  const book = await bookForWrite(f);
  if (!book) return { ok: false, message: "You can look at these books but not change them." };
  const horse = idIn(f, "horse");
  if (horse && !(await horseChoices(book.barnId)).some((h) => h.id === horse)) return { ok: false, message: "Pick a horse from the list." };
  const row = {
    side: sideOf(kind), kind, name, animal_id: horse, value_cents: value, cost_cents: centsIn(f, "cost"), bought_on: dayIn(f, "bought"),
    payment_cents: centsIn(f, "payment"), rate_pct: rate, notes: text(f, "notes", NOTE_LEN) || null,
  };
  const id = idIn(f, "id");
  return runSave("save asset", async (sb, userId) => {
    if (!id) {
      const { error } = await sb.from("money_assets").insert({ ...row, barn_id: book.barnId, created_by: userId });
      return { error, message: "Added." };
    }
    const { data, error } = await sb.from("money_assets").update(row).eq("id", id).select("id");
    if (!error && !data?.length) return { error: { message: "HG_NOT_FOUND: that is gone" }, message: "" };
    return { error, message: "Saved." };
  });
}
