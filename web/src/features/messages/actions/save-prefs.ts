"use server";
import { revalidatePath } from "next/cache";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";

export async function savePrefs(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await ask("msg_prefs_save", { p_receipts: f.get("receipts") === "on", p_presence: f.get("presence") === "on", p_who: f.get("who") === "people_i_know" ? "people_i_know" : "everyone" }, "That didn't save. Try again.");
  revalidatePath("/messages", "layout");
  return r.ok ? { said: "Saved." } : { error: r.error };
}
