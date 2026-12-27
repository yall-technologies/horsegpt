"use server";
import { centsIn, dayIn, idIn, text, type Result } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { runSave } from "../services/run-save";

export async function addGoalAction(f: FormData): Promise<Result> {
  const name = text(f, "name", WORDS.short);
  const cents = centsIn(f, "amount");
  if (!name) return { ok: false, message: "Say what you are saving for." };
  if (!cents) return { ok: false, message: "Put how much you need, in dollars." };
  return runSave("add goal", async (sb, userId) => {
    const { error } = await sb.from("money_goals").insert({ created_by: userId, barn_id: idIn(f, "barn"), animal_id: idIn(f, "animal"), name, target_cents: cents, by_on: dayIn(f, "by") });
    return { error, message: "Saved the goal." };
  });
}
