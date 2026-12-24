"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import type { AdminState } from "./save-listing-action";

/** Marks one alert handled. Who and when goes in the audit log. */
export async function handleAlertAction(_: AdminState, f: FormData): Promise<AdminState> {
  if (!(await getMe())?.isAdmin) return { error: "Only HorseGPT admins can do that." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_ack_alert", { p_alert: String(f.get("id") ?? "") });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/admin");
  return { ok: "Handled." };
}
