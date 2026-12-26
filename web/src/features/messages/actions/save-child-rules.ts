"use server";
import { revalidatePath } from "next/cache";
import type { FormResult } from "../domain/form-result";
import { ask } from "../services/ask";

export async function saveChildRules(_: FormResult, f: FormData): Promise<FormResult> {
  const teen = String(f.get("teen") ?? "");
  const r = await ask("guardian_msg_rules_set", { p_teen: teen, p_private_off: f.get("private_on") !== "on", p_groups_off: f.get("groups_on") !== "on" }, "That didn't save. Try again.");
  revalidatePath(`/parent/${teen}`);
  return r.ok ? { said: "Saved. Your child gets a note about the change." } : { error: r.error };
}
