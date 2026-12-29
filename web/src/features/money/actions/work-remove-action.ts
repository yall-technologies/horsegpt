"use server";
import { runSave } from "../services/run-save";
import { idIn, type Result } from "../domain/form";

/** Removes work that hasn't been paid. */
export async function workRemoveAction(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That entry is gone. Reload the page." };
  return runSave("work remove", async (sb) => {
    const { data, error } = await sb.from("money_work").delete().eq("id", id).select("id");
    return { error: error ?? (data?.length ? null : { message: "HG_PAID: that work is already paid. Take the payment back first" }), message: "Removed." };
  });
}
