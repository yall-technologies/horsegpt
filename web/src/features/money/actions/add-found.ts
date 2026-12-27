"use server";
import { idIn, text, type Result } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

export async function addFoundAction(f: FormData): Promise<Result> {
  const table = text(f, "table", WORDS.short), id = idIn(f, "id");
  if (!table || !id) return { ok: false, message: "That cost is gone." };
  return runSave("add found cost", async (sb) => {
    const r = await sb.rpc("money_found_add", { p_table: table, p_id: id, p_category: idIn(f, "category") });
    return { error: r.error, message: "Added to your books." };
  });
}
