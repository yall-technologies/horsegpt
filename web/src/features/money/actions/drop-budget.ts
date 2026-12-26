"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function dropBudgetAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That budget is gone. Reload the page." };
  return runSave("drop budget", async (sb) => {
    const { data, error } = await sb.from("money_budgets").delete().eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that budget is gone" }), message: "Removed the budget." };
  });
}
