"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

/** Either side ends it: the owner stops sharing, or the person looking stops looking. */
export async function endView(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That is already off." };
  return runSave("end view", async (sb) => {
    const { error } = await sb.rpc("money_viewer_end", { p_id: id });
    return { error, message: "Stopped." };
  });
}
