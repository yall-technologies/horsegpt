"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";
import { takeOut } from "../services/loss-files";

/** Takes one photo off a loss, and out of storage when it is the member's own file. */
export async function photoDropAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id");
  if (!id) return say(false, "That photo is gone. Reload the page.");
  return runSave("photo drop", async (sb, userId) => {
    const { data } = await sb.from("fund_loss_photos").select("file_path").eq("id", id).maybeSingle();
    const { error } = await sb.rpc("fund_photo_drop", { p_id: id });
    if (!error && data) await takeOut([(data as { file_path: string }).file_path], userId);
    return { error, message: "Removed." };
  });
}
