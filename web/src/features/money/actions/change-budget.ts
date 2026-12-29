"use server";
import { centsIn, idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function changeBudgetAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const cents = centsIn(f, "amount");
  if (!id) return { ok: false, message: "That budget is gone. Reload the page." };
  if (!cents) return { ok: false, message: "Put the most you want to spend, in dollars." };
  return runSave("change budget", async (sb) => {
    const { data, error } = await sb.from("money_budgets").update({ amount_cents: cents }).eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that budget is gone" }), message: "Saved the new amount." };
  });
}
