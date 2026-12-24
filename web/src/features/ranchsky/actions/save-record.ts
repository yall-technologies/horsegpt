"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a ranch note." };
  const barn_label = String(form.get("barn_label") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  if (!barn_label || !note) return { ok: false, error: "Enter both a barn label and note." };
  const sb = await supabaseServer();
  const { error } = await sb.from("ranchsky_notes").insert({ owner_id: me.userId, barn_label, note });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/weather");
  return { ok: true };
}
