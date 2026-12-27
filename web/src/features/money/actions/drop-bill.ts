"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Remove a bill from the list. */
export async function dropBillAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That bill is gone. Reload the page." };
  return runSave("drop bill", async (sb) => {
    const { error } = await sb.rpc("money_bill_drop", { p_id: id });
    return { error, message: "Removed the bill." };
  });
}
