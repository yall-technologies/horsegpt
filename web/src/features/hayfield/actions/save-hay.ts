"use server";
import { db } from "@core/data/db";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, maybe, num, pick, say, text, typedButBad, whole, words, type FormResult } from "@core/forms/read";
import { BALE, FIELD, keysOf, LOT_STATUS } from "../config/limits";

const NUMBERS = { tons: "tons", bale_lb: "the bale weight", moisture_pct: "moisture", protein_pct: "protein", adf_pct: "ADF", ndf_pct: "NDF", sugar_starch_pct: "sugar and starch", feed_value: "the feed value" } as const;

/** Adds a cutting of hay or changes one, with its bales and its lab test. */
export async function saveHay(_: FormResult, f: FormData): Promise<FormResult> {
  const label = text(f, "lot_label", FIELD.name), status = pick(f, "status", keysOf(LOT_STATUS)), rowId = id(f, "id"), bales = whole(f, "bales");
  if (!label) return say(false, "Name the hay, like North field, first cutting.");
  if (!status) return say(false, LOST);
  const read: Record<string, number | null> = {};
  for (const [k, words] of Object.entries(NUMBERS)) {
    read[k] = num(f, k);
    if (typedButBad(f, k, read[k])) return say(false, `Type ${words} as a number.`);
  }
  if (typedButBad(f, "bales", bales)) return say(false, "Type the bales as a number.");
  const { userId } = await db();
  const r = await saveRow("hayfield_lots", rowId, {
    ...(rowId ? {} : { owner_id: userId }), lot_label: label, status, ...read, bales, field_id: id(f, "field_id"), farm_id: id(f, "farm_id"), cutting_no: whole(f, "cutting_no") || null,
    cut_on: day(f, "cut_on"), baled_on: day(f, "baled_on"), bale_kind: maybe(f, "bale_kind", keysOf(BALE)), test_on: day(f, "test_on"), test_lab: words(f, "test_lab", FIELD.name),
    stored_at: words(f, "stored_at", FIELD.title), notes: words(f, "notes", FIELD.long),
  });
  return after(r, "The hay is saved.", "/hay", "/hay/stock", "/hay/fields/[id]");
}
