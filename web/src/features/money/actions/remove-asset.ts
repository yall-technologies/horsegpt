"use server";
import { idIn, type Result } from "../domain/form";
import { runSave } from "../services/run-save";

export async function removeAsset(f: FormData): Promise<Result> {
  const id = idIn(f, "id");
  if (!id) return { ok: false, message: "That is already gone." };
  return runSave("remove asset", async (sb) => {
    const { error } = await sb.from("money_assets").delete().eq("id", id);
    return { error, message: "Removed." };
  });
}
