"use server";
import { revalidatePath } from "next/cache";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { supabaseServer } from "@core/supabase/server";
import { reasonOk } from "../domain/reason-ok";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveSpecialistAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const slug = String(f.get("slug") ?? "");
  const prompt = String(f.get("prompt") ?? "");
  const route = String(f.get("route") ?? "fast");
  const tools = String(f.get("tools") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const hops = Number(f.get("hops") ?? 1);
  const enabled = String(f.get("enabled") ?? "") === "true";
  const reason = String(f.get("reason") ?? "").trim();
  const min = await readAuditReasonMin();
  if (!reasonOk(reason, min)) return { error: `Write a reason of at least ${min} letters. It goes in the audit log.` };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("ai_save_specialist", {
    p_slug: slug, p_prompt: prompt, p_route: route, p_tools: tools, p_hops: hops, p_enabled: enabled, p_reason: reason,
  });
  if (error) return { error: "The specialist didn't save. Try again." };
  revalidatePath("/studio/specialists");
  revalidatePath("/admin/specialists");
  return { done: "Specialist saved." };
}
