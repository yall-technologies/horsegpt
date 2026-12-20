"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { rulebookReady } from "./rulebook-ready";

export async function setRulebookSettingAction(_: { error?: string; done?: string }, f: FormData) {
  const reason = String(f.get("reason") ?? "").trim();
  const blocked = await rulebookReady(reason);
  if (blocked) return blocked;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("rulebook_set_setting", {
    p_key: String(f.get("key") ?? ""),
    p_value: String(f.get("value") ?? ""),
    p_reason: reason,
  });
  if (error) return { error: "The setting didn't save. Try again." };
  revalidatePath("/admin/rulebook");
  revalidatePath("/studio/rulebook");
  return { done: "Setting saved." };
}
