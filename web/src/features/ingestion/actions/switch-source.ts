"use server";
import { revalidatePath } from "next/cache";
import { forgetCached } from "@core/data/user-cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SourceState = { error?: string; done?: string };

/** Turns one outside source off or on for every screen and the chat. Nothing is deleted. */
export async function switchSource(_: SourceState, f: FormData): Promise<SourceState> {
  if (!(await getMe())?.isAdmin) return { error: "Only an admin can do that. Sign in again." };
  const off = f.get("off") === "true";
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_source_switch", { p_source: String(f.get("id") ?? ""), p_off: off, p_reason: String(f.get("reason") ?? "") });
  if (error) return { error: error.code === "22023" ? "Write a longer reason. It goes in the audit log." : "That didn't save. Try again." };
  forgetCached("off-sources");
  revalidatePath("/admin/ingestion");
  return { done: off ? "Off. Its records are gone from every screen within a minute." : "On again. Its records are back within a minute." };
}
