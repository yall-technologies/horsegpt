"use server";
import { centsIn, idIn, oneOf, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

const TWICE = "You already have a budget like that. Change its amount instead.";

export async function addBudgetAction(f: FormData): Promise<Result> {
  const cents = centsIn(f, "amount");
  const period = oneOf(f, "period", ["month", "year"]);
  if (!cents) return { ok: false, message: "Put the most you want to spend, in dollars." };
  if (!period) return { ok: false, message: "Pick a month or a year." };
  let twice = false;
  const r = await runSave("add budget", async (sb, userId) => {
    const { error } = await sb.from("money_budgets").insert({ created_by: userId, barn_id: idIn(f, "barn"), animal_id: idIn(f, "animal"), category_id: idIn(f, "category"), period, amount_cents: cents });
    twice = error?.code === "23505";
    return { error, message: "Saved the budget." };
  });
  return twice ? { ok: false, message: TWICE } : r;
}
