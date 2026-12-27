"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function finishGoalAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That goal is gone. Reload the page." };
  return runSave("finish goal", async (sb) => {
    const { data, error } = await sb.from("money_goals").update({ done_at: new Date().toISOString() }).eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_NOT_FOUND: that goal is gone" }), message: "Marked done." };
  });
}
