import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { problemWords } from "@core/forms/problems";
import { FIELD } from "../config/limits";

/** Adds each line to a list as its own item. */
export async function putOnList(place: string, list: string, lines: string[], more: { amount?: string | null; aisle?: string | null } = {}): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.from("homestead_items").insert(lines.map((l) => ({ place_id: place, list_id: list, body: l.slice(0, FIELD.body), ...more })));
  if (!error) return { ok: true, id: list };
  const said = problemWords(error.message);
  return said ? { ok: false, error: said } : savedError(error, "homestead_items");
}
