"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "@/components/admin/reason-form";
import { parseAiModel } from "../domain/parse-ai-model";
import { adminReason } from "./admin-reason";

/** Adds models to an account (typed by hand or ticked from the fetched list) or changes one (on/off, reads photos). */
export async function saveAiModelAction(_: FormState, f: FormData): Promise<FormState> {
  const who = await adminReason(f);
  if ("error" in who) return who;
  const account = String(f.get("account") ?? "");
  const typed = String(f.get("model_id") ?? "").trim();
  const ids = [...f.getAll("pick").map(String), ...(typed ? [typed] : [])];
  if (ids.length === 0) return { error: "Type a model id or tick one from the list." };
  const sb = (await supabaseServer()).schema("horsegpt");
  for (const raw of ids) {
    const id = parseAiModel(raw);
    if (typeof id !== "string") return id;
    const { error } = await sb.rpc("admin_save_ai_model", {
      p_account: account, p_model_id: id, p_source: f.getAll("pick").includes(raw) ? "fetched" : "typed",
      p_reads_images: f.get("reads_images") === "true", p_enabled: f.get("enabled") !== "false", p_reason: who.reason,
    });
    if (error) return { error: `${id} didn't save. Try again.` };
  }
  revalidatePath("/admin/ai-accounts");
  return { done: `Saved ${ids.length} model${ids.length === 1 ? "" : "s"}. Put them behind a preset to use them.` };
}
