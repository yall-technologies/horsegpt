"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { rulebookReady } from "./rulebook-ready";

export async function reviewChangeAction(_: { error?: string; done?: string }, f: FormData) {
  const reason = String(f.get("reason") ?? "").trim();
  const blocked = await rulebookReady(reason);
  if (blocked) return blocked;
  const sb = await supabaseServer();
  const { error } = await sb.rpc("rulebook_mark_change_reviewed", {
    p_id: String(f.get("id") ?? ""),
    p_reason: reason,
  });
  if (error) return { error: "The change review didn't save. Try again." };
  revalidatePath("/admin/rulebook");
  revalidatePath("/studio/rulebook");
  return { done: "Change marked reviewed." };
}
