"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";
import { takeOut } from "../services/loss-files";

/** Removes one loss with its photos. The member's own files leave storage too. */
export async function lossDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That loss is gone. Reload the page.");
  return runSave("loss drop", async (sb, userId) => {
    const { data } = await sb.from("fund_loss_photos").select("file_path").eq("loss_id", id);
    const { error } = await sb.rpc("fund_loss_drop", { p_id: id });
    if (!error && data) await takeOut((data as { file_path: string }[]).map((p) => p.file_path), userId);
    return { error, message: "Removed." };
  });
}
