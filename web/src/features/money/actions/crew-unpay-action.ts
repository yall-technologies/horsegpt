"use server";
import { runSave } from "../services/run-save";
import { idIn, type Result } from "../domain/form";

/** Takes a written-down payment back: the work is owed again and the expense leaves the books. */
export async function crewUnpayAction(f: FormData): Promise<Result> {
  const run = idIn(f, "run");
  if (!run) return { ok: false, message: "That payment is gone. Reload the page." };
  return runSave("crew unpay", async (sb) => {
    const { error } = await sb.rpc("money_crew_unpay", { p_run: run });
    return { error, message: "Taken back." };
  });
}
