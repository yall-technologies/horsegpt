"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";

/** Removes one loss and its list of photos. */
export async function lossDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That loss is gone. Reload the page.");
  return runSave("loss drop", async (sb) => {
    const { error } = await sb.rpc("fund_loss_drop", { p_id: id });
    return { error, message: "Removed." };
  });
}
