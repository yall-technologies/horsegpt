"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

const list = (f: FormData, name: string) =>
  [...new Set(String(f.get(name) ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean))];

export async function saveToolAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ai_save_tool", {
    p_key: String(f.get("key") ?? ""), p_always: f.get("always") === "on",
    p_ai_tools: list(f, "ai_tools"), p_words: list(f, "words"), p_pages: list(f, "pages"), p_reason: reason,
  });
  if (error) return { error: "The AI tool didn't save. Try again." };
  revalidatePath("/studio/tools");
  revalidatePath("/admin/tools");
  return { done: "AI tool saved. The next question uses it." };
}
