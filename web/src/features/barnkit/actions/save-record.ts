"use server";
import { saidError } from "@core/data/said-error";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";

export type SaveRecordResult = { ok: boolean; error?: string };

export async function saveRecordAction(form: FormData): Promise<SaveRecordResult> {
  const me = await getMe();
  if (!me) return { ok: false, error: "Sign in to save a kit item." };
  const item_label = String(form.get("item_label") ?? "").trim();
  if (!item_label) return { ok: false, error: "Enter an item label." };
  const sb = await supabaseServer();
  const { error } = await sb.from("barnkit_items").insert({ owner_id: me.userId, item_label });
  if (error) return { ok: false, error: saidError(error) };
  revalidatePath("/kit");
  return { ok: true };
}
