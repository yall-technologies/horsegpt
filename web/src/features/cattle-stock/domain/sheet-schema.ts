import { z } from "zod";
import { STOCK_KINDS, STOCK_SEXES, STOCK_USES } from "../../../../lib/stock-use.ts";
import { TEXT, WIDE } from "../config/limits.ts";
import { COLOR_MAX, OFFICIAL } from "./sheet.ts";

// What an import may send, checked again on the server.
const keys = (list: readonly (readonly [string, string])[]) => list.map(([k]) => k);
const words = (max: number) => z.string().trim().min(1).max(max).nullable();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

export const StockRowSchema = z.object({
  tag: z.string().trim().min(1).max(TEXT.tag),
  kind: z.enum(keys(STOCK_KINDS)), kind_other: words(TEXT.word),
  use_for: z.enum(keys(STOCK_USES)).nullable(), use_other: words(TEXT.word),
  sex: z.enum(keys(STOCK_SEXES)).nullable(), sex_other: words(TEXT.word),
  breed: words(TEXT.word), color: words(COLOR_MAX), born_on: day,
  weight_lb: z.number().int().min(1).max(WIDE.weight).nullable(),
  name: words(TEXT.name), official_id: z.string().trim().min(OFFICIAL.min).max(OFFICIAL.max).nullable(), notes: words(TEXT.notes),
  sire_name: words(TEXT.name), dam_name: words(TEXT.name),
});
export const StockRowsSchema = z.array(StockRowSchema).min(1);
