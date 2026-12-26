"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { rulebookReady } from "./rulebook-ready";

export async function setRulebookRuleAction(_: { error?: string; done?: string }, f: FormData) {
  const reason = String(f.get("reason") ?? "").trim();
  const blocked = await rulebookReady(reason);
  if (blocked) return blocked;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("rulebook_set_rule", {
    p_id: String(f.get("id") ?? ""),
    p_amount: String(f.get("amount") ?? ""),
    p_detail: String(f.get("detail") ?? ""),
    p_source_url: String(f.get("source") ?? "").trim(),
    p_reason: reason,
  });
  if (error?.message.includes("HG_NOT_FOUND")) return { error: "Someone else changed this rule. Reload the page to see their version, then make your change." };
  if (error) return { error: "The rule didn't save. It needs what the rule says and a source link that starts with https." };
  revalidatePath("/admin/rulebook");
  revalidatePath("/studio/rulebook");
  return { done: "Rule saved as a new version. The old one is kept." };
}
