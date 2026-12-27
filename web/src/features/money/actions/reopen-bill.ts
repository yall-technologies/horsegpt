"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Take back paid or skipped. */
export async function reopenBillAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That bill is gone. Reload the page." };
  return runSave("reopen bill", async (sb) => {
    const { error } = await sb.rpc("money_bill_reopen", { p_id: id });
    return { error, message: "Open again." };
  });
}
