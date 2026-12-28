"use server";
import { change } from "../data/call";
import { headWords, id, say, tapId, type FormResult } from "../domain/form";
import { StockRowsSchema } from "../domain/sheet-schema";
import { after } from "../services/after";

const BAD = "That list couldn't be read. Read the file again and check the lines.";
function parsed(raw: string) {
  try { return StockRowsSchema.safeParse(JSON.parse(raw)); } catch { return null; }
}
/** Adds the animals on the checked list. Tags already there are left alone. */
export async function importStockAction(_: FormResult, f: FormData): Promise<FormResult> {
  const rows = parsed(String(f.get("rows") ?? "")), tap = tapId(f);
  if (!rows?.success) return say(false, BAD);
  const r = await change<{ added: number; skipped: number }[]>("stock_import", { p_rows: rows.data, p_barn: id(f, "barn"), p_herd: id(f, "herd"), p_ref: tap });
  const added = r.ok ? (r.id[0]?.added ?? 0) : 0;
  return after(r, (got) => {
    const skipped = got[0]?.skipped ?? 0;
    const already = skipped ? ` ${skipped} ${skipped === 1 ? "was" : "were"} already on your list.` : "";
    return `Added ${headWords(added)}.${already}`;
  }, added ? tap : undefined);
}
