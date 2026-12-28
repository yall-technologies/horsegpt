"use server";
import { send, told } from "@core/desk/call";
import { cents, id, maybe, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { amountOf } from "../domain/stock";
import { PRO_WORDS } from "../domain/words";

export async function saveStock(_: DeskResult, f: FormData): Promise<DeskResult> {
  const page = id(f, "page"), low = amountOf(text(f, "low_at")), price = cents(f, "price");
  if (!page) return STALE;
  if (!text(f, "name")) return wrong("Type what it is.");
  if (low === "bad") return wrong("Type the low mark as a number, like 5.");
  if (price === "bad") return wrong("Type the price like 25 or 25.50.");
  const p = { name: text(f, "name"), unit: text(f, "unit"), lot: maybe(f, "lot"), expires_on: maybe(f, "expires_on"), controlled: ticked(f, "controlled"), low_at: low, price_cents: price, label_text: maybe(f, "label_text"), archived: ticked(f, "archived") };
  return told(await send("pro_stock_save", { p_page: page, p_stock: id(f, "stock"), p }, PRO_WORDS), "Saved.", "/pro");
}
