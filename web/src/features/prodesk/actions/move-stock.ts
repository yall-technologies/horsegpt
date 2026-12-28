"use server";
import { send, told } from "@core/desk/call";
import { id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { amountOf } from "../domain/stock";
import { amountWords, WHYS } from "../domain/stock-log";
import { PRO_WORDS } from "../domain/words";

export async function moveStock(_: DeskResult, f: FormData): Promise<DeskResult> {
  const stock = id(f, "stock"), line = id(f, "line"), why = text(f, "why"), qty = amountOf(text(f, "qty"));
  if (!stock || !line) return STALE;
  if (!WHYS.some((w) => w.code === why)) return wrong("Pick what happened.");
  if (qty === null || qty === "bad") return wrong("Type how many, like 2 or 2.5.");
  const r = await send<number>("pro_stock_move", { p_stock: stock, p_id: line, p_why: why, p_qty: qty, p_horse: id(f, "horse"), p_visit: null, p_witness: maybe(f, "witness"), p_note: maybe(f, "note") }, PRO_WORDS);
  return told(r, `Written down. ${r.ok ? amountWords(r.data) : ""} on hand now.`, "/pro");
}
