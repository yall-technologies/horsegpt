"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, supabaseServer } from "@/lib/supabase/server";
import { isState } from "@/lib/states";

export type AState = { error?: string; saved?: boolean };
const ROLES = ["rider", "trainer", "owner", "breeder", "producer", "farm", "business", "fan"];

export async function saveAccount(_: AState, form: FormData): Promise<AState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const first = String(form.get("first_name") ?? "").trim();
  const last = String(form.get("last_name") ?? "").trim();
  const city = String(form.get("city") ?? "").trim();
  const state = String(form.get("state") ?? "");
  const roles = form.getAll("roles").map(String).filter((r) => ROLES.includes(r));
  const photo = String(form.get("photo_path") ?? "");
  if (!first || !last || first.length > 60 || last.length > 60) return { error: "Type your first and last name (up to 60 letters each)." };
  if (state && !isState(state)) return { error: "Pick your state from the list." };
  if (city.length > 80) return { error: "Town or city can be up to 80 letters." };
  if (photo && !photo.startsWith(`${me.userId}/`)) return { error: "That photo didn't upload. Try again." };
  const sb = await supabaseServer();
  const { error } = await sb.from("accounts").update({
    first_name: first, last_name: last, city: city || null, residence_state: state || null, roles,
    ...(photo ? { photo_path: photo } : {}),
    setup_done_at: new Date().toISOString(),
  }).eq("user_id", me.userId);
  if (error) return { error: "Your changes didn't save. Try again." };
  revalidatePath("/account");
  if (form.get("welcome") === "1") redirect("/chat");
  return { saved: true };
}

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
