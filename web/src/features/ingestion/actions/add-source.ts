"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { SourceState } from "./switch-source";

const SAY: Record<string, string> = { "22023": "That isn't a web address. Try one like example.com.", "23505": "That name or web address is already on the list." };

/** Adds a site to the list, so it can be switched off by its web address. */
export async function addSource(_: SourceState, f: FormData): Promise<SourceState> {
  if (!(await getMe())?.isAdmin) return { error: "Only an admin can do that. Sign in again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_source_add", { p_name: String(f.get("name") ?? ""), p_host: String(f.get("host") ?? "") });
  if (error) return { error: SAY[error.code] ?? "That didn't save. Try again." };
  revalidatePath("/admin/ingestion");
  return { done: "Added. You can switch it off below." };
}
