"use server";
import { idIn, oneOf, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** The client's yes or no to an estimate. Nothing is charged either way. */
export async function answerEstimateAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  const answer = oneOf(f, "answer", ["yes", "no"]);
  if (!id || !answer) return { ok: false, message: "That estimate is gone. Reload the page." };
  return runSave("answer estimate", async (sb) => {
    const { error } = await sb.rpc("estimate_answer", { p_invoice: id, p_yes: answer === "yes" });
    return { error, message: answer === "yes" ? "You said yes. They have been told." : "You said no. They have been told." };
  });
}
