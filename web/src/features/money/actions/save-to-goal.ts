"use server";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { centsIn, idIn, oneOf, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Note money set aside for a goal, or taken back out. No money moves. */
export async function saveToGoalAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const cents = centsIn(f, "amount");
  const way = oneOf(f, "way", ["in", "out"]);
  if (!id || !way) return { ok: false, message: "That goal is gone. Reload the page." };
  if (!cents) return { ok: false, message: "Put an amount in dollars." };
  const today = todayIn(await getTz());
  return runSave("save to goal", async (sb, userId) => {
    if (way === "out") {
      const have = await sb.from("money_goal_adds").select("amount_cents").eq("goal_id", id);
      if (have.error) return { error: have.error, message: "" };
      const saved = (have.data ?? []).reduce((n, a) => n + Number(a.amount_cents), 0);
      if (cents > saved) return { error: { message: "HG_TOO_MUCH: that is more than you have set aside for it" }, message: "" };
    }
    const { error } = await sb.from("money_goal_adds").insert({ created_by: userId, goal_id: id, amount_cents: way === "in" ? cents : -cents, added_on: today });
    return { error, message: way === "in" ? "Set aside." : "Taken back." };
  });
}
