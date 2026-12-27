"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Skip this time: nothing is written in the books, and a repeating bill moves to its next day. */
export async function skipBillAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That bill is gone. Reload the page." };
  return runSave("skip bill", async (sb) => {
    const { error } = await sb.rpc("money_bill_done", { p_id: id, p_paid: false });
    return { error, message: "Skipped." };
  });
}
