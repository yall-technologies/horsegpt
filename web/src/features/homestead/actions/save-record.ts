"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a place." };
  const place_label = String(form.get("place_label") ?? "").trim();
  if (!place_label) return { ok: false, error: "Enter a place label." };
  const sb = await supabaseServer();
  const { error } = await sb.from("homestead_places").insert({ owner_id: me.userId, place_label });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/homestead");
  return { ok: true };
}
