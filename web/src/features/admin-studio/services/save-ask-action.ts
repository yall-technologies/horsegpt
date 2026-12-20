"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { isStudioAdminNow } from "../server/require-studio-admin";

export async function saveAskAction(_: { error?: string; done?: string }, f: FormData) {
  if (!(await isStudioAdminNow())) return { error: "Only an admin can do that. Sign in again." };
  const raw = String(f.get("raw") ?? "").trim();
  const link = String(f.get("link") ?? "").trim();
  if (raw.length < 1) return { error: "Paste the ask in the owner's words." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("starter_save_ask", { p_raw: raw, p_link: link || null });
  if (error) return { error: error.message.includes("does not exist") ? "Asks aren't switched on yet." : "The ask didn't save. Try again." };
  revalidatePath("/admin/asks");
  revalidatePath("/studio/asks");
  return { done: "Ask saved." };
}
