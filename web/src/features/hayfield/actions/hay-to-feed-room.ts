"use server";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { saveItem } from "@/lib/data/inventory";
import { FIELD } from "../config/limits";

const REORDER_DAYS = 14;
/** Puts a stored lot in Feed and supplies, by the bale, so feeding it counts it down there. */
export async function hayToFeedRoom(_: FormResult, f: FormData): Promise<FormResult> {
  const lot = id(f, "id");
  if (!lot) return say(false, LOST);
  const { sb } = await db();
  const { data } = await sb.from("hayfield_lots").select("lot_label,bales,inventory_item_id").eq("id", lot).maybeSingle();
  const l = data as { lot_label: string; bales: number | null; inventory_item_id: string | null } | null;
  if (!l) return say(false, LOST);
  if (l.inventory_item_id) return say(false, "It's already in Feed and supplies.");
  if (!l.bales) return say(false, "Add how many bales there are first.");
  const made = await saveItem(null, { name: l.lot_label.slice(0, FIELD.short), kind: "hay", unit: "bales", onHand: l.bales, manualUse: null, reorderDays: REORDER_DAYS, notes: null, price: null, lot: null, exp: null, pack: null, vendor: null, useFeed: false });
  if (!made.ok) return say(false, made.error);
  return after(await saveRow("hayfield_lots", lot, { inventory_item_id: made.id }), "It's in Feed and supplies now.", "/hay/stock", "/barn/stock");
}
