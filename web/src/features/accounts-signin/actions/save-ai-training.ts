"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@/lib/supabase/server";

export type TState = { error?: string; saved?: boolean; optedOut?: boolean };

// Settings > Privacy: "Help improve HorseGPT's AI" (Kinnon, Dec 16, 2026). On by default; members can turn it off.
// Backend: horsegpt.accounts.ai_training_opt_out (20261217080000_horsegpt_free_app_ai_plans.sql).
export async function saveAiTraining(_: TState, form: FormData): Promise<TState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const optedOut = form.get("ai_training") !== "on";
  const sb = await supabaseServer();
  const { error } = await sb.from("accounts").update({ ai_training_opt_out: optedOut }).eq("user_id", me.userId);
  if (error) return { error: "Your choice didn't save. Try again in a minute." };
  revalidatePath("/account");
  return { saved: true, optedOut };
}
