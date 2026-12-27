"use server";
import { idIn, text, type Result } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

export async function skipFoundAction(f: FormData): Promise<Result> {
  const table = text(f, "table", WORDS.short), id = idIn(f, "id");
  if (!table || !id) return { ok: false, message: "That cost is gone." };
  return runSave("skip found cost", async (sb) => {
    const r = await sb.from("money_skips").insert({ source_table: table, source_id: id });
    return { error: r.error, message: "Left out of your books." };
  });
}
