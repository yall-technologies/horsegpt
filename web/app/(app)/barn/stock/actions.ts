"use server";
import { revalidatePath } from "next/cache";
import { isYmd } from "@/lib/care-dates";
import { STOCK_KINDS } from "@/lib/barn-shared";
import { ANY_AMOUNT, WHY_WORDS, readNumber } from "@/lib/read-number";
import { deleteItem, receiveDelivery, recount, saveItem } from "@/lib/data/inventory";

export type Result = { ok: boolean; message: string; id?: string };
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string): number | null | "bad" => { const s = str(f, k, 14).replace(",", ".").replace(/^\$/, ""); if (s === "") return null; const n = Number(s); return Number.isFinite(n) ? n : "bad"; };
/** How much or how many: null when left empty, the words to show when it can't be read. */
const amountOf = (f: FormData, k: string): number | null | { why: string } => {
  const s = str(f, k, 20), r = readNumber(s, ANY_AMOUNT);
  return !s ? null : r.ok ? r.value : { why: WHY_WORDS[r.why] };
};
const refresh = () => { for (const p of ["/barn", "/barn/stock", "/today", "/barn/feed"]) revalidatePath(p); };
const bad = (message: string): Result => ({ ok: false, message });

export async function saveItemAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const name = str(f, "name", 120), kind = str(f, "kind", 14);
    if (!name) return bad("Give it a name, for example \"Coastal hay\".");
    if (!(STOCK_KINDS as readonly string[]).includes(kind)) return bad("Pick what kind of supply it is.");
    const onHand = amountOf(f, "on_hand"), use = amountOf(f, "use"), reorder = num(f, "reorder") ?? 7, price = num(f, "price"), pack = amountOf(f, "pack");
    if (typeof onHand === "object" && onHand) return bad(onHand.why);
    if (typeof use === "object" && use) return bad(use.why);
    if (typeof pack === "object" && pack) return bad(pack.why);
    if (onHand == null) return bad("How much is on hand? Enter 0 or more.");
    if (reorder === "bad" || !Number.isInteger(reorder) || reorder < 0 || reorder > 365) return bad("Warn me when days left is a whole number from 0 to 365.");
    if (price === "bad" || (price != null && price < 0)) return bad("Price per unit should be 0 or more.");
    if (pack != null && pack <= 0) return bad("Pack size should be more than 0, for example 50 for a 50 lb bag.");
    const exp = str(f, "exp", 10);
    if (exp && !isYmd(exp)) return bad("Pick the expiry date.");
    const id = str(f, "id", 40);
    const r = await saveItem(id || null, { name, kind, unit: str(f, "unit", 20) || null, onHand, manualUse: use, reorderDays: reorder, notes: str(f, "notes", 400) || null,
      price, lot: str(f, "lot", 30) || null, exp: exp || null, pack, vendor: str(f, "vendor", 30) || null, useFeed: f.get("useFeed") === "on" });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: id ? `Saved changes to "${name}".` : `Added "${name}".`, id: r.id };
  } catch { return bad(OFFLINE); }
}

export async function deleteItemAction(id: string): Promise<Result> {
  try {
    if (!isUuid(id)) return bad("That item is gone.");
    const r = await deleteItem(id);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Removed." };
  } catch { return bad(OFFLINE); }
}

export async function receiveAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40);
    if (!isUuid(id)) return bad("That item is gone.");
    const qty = amountOf(f, "qty"), price = num(f, "price"), total = num(f, "total");
    if (typeof qty === "object" && qty) return bad(qty.why);
    if (qty == null || !(qty > 0)) return bad("How much came in? Enter a number above 0.");
    if (price === "bad" || total === "bad" || (price != null && price < 0) || (total != null && total < 0)) return bad("Prices should be 0 or more.");
    const exp = str(f, "exp", 10);
    if (exp && !isYmd(exp)) return bad("Pick the expiry date.");
    const r = await receiveDelivery(id, { qty, price, total, lot: str(f, "lot", 30) || null, exp: exp || null, vendor: str(f, "vendor", 30) || null, asExpense: f.get("expense") === "on" });
    if (!r.ok) return bad(r.error);
    refresh(); revalidatePath("/money");
    return { ok: true, message: `Delivery added. ${r.id.onHand} on hand now.${r.id.expense ? " Saved as an expense too." : ""}` };
  } catch { return bad(OFFLINE); }
}

export async function recountAction(_: Result | null, f: FormData): Promise<Result> {
  try {
    const id = str(f, "id", 40), qty = amountOf(f, "qty");
    if (!isUuid(id)) return bad("That item is gone.");
    if (typeof qty === "object" && qty) return bad(qty.why);
    if (qty == null) return bad("Type what you counted: 0 or more.");
    const r = await recount(id, qty);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: `Counted: ${qty} on hand.` };
  } catch { return bad(OFFLINE); }
}
