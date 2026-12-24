"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a watch alert." };
  const title = String(form.get("title") ?? "").trim();
  if (!title) return { ok: false, error: "Enter an alert title." };
  const sb = await supabaseServer();
  const { error } = await sb.from("ranchwatch_alerts").insert({ owner_id: me.userId, title });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/watch");
  return { ok: true };
}
