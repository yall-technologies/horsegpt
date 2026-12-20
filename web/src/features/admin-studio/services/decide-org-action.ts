"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { rulebookReady } from "./rulebook-ready";

export async function decideOrgAction(_: { error?: string; done?: string }, f: FormData) {
  const reason = String(f.get("reason") ?? "").trim();
  const blocked = await rulebookReady(reason);
  if (blocked) return blocked;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("rulebook_decide_org", {
    p_id: String(f.get("id") ?? ""),
    p_status: String(f.get("status") ?? ""),
    p_kind: String(f.get("kind") ?? ""),
    p_reason: reason,
  });
  if (error) return { error: "The organization decision didn't save. Try again." };
  revalidatePath("/admin/rulebook");
  revalidatePath("/studio/rulebook");
  return { done: "Organization saved." };
}
