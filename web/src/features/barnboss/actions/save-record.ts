"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in first" };
  const barn_label = String(form.get("barn_label") ?? "").trim();
  const title = String(form.get("title") ?? "").trim();
  if (!barn_label || !title) {
    return { ok: false, error: "Enter both a barn name and a chore title." };
  }
  const sb = await supabaseServer();
  const { error } = await sb.from("barnboss_chores").insert({ owner_id: me.userId, barn_label, title });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/barn");
  return { ok: true };
}
