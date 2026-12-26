"use server";
import { change } from "../data/call";
import { id, say, text, type FormResult } from "../domain/form";
import { after } from "../services/after";

const TABLES = new Set(["use", "health", "care", "weight", "breeding", "sale"]);
export async function removeLineAction(_: FormResult, f: FormData): Promise<FormResult> {
  const row = id(f, "row"), table = text(f, "table");
  if (!row || !TABLES.has(table)) return say(false, "That isn't there any more. Refresh the page.");
  return after(await change("stock_line_remove", { p_table: table, p_id: row }), "Taken off.");
}
